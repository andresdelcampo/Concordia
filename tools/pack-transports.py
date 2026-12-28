"""Pack Origin's Wing Commander II transport, station and escort models.

Usage: python tools/pack-transports.py path/to/folder-with-CIC-zips
Writes Transports.bin (Clydesdale, space station) and Capships.bin (Gilgamesh
destroyer, Waterloo cruiser). The folder holds ANCLYDE.zip, ANSPST.zip,
ANGILGA.zip and ANWATER.zip from
https://www.wcnews.com/wcpedia/WC3D_Collection_Index (Wing Commander II section).
Requires Pillow and NumPy. The archives are only read.
Textures are redrawn at higher resolution with crisp seams, hatches and vents plus
a height map; smoothing groups give hard and soft edges, and curved hulls are
subdivided so the 1991 facets no longer show up close.
"""
import io
import json
import random
import struct
import sys
import zipfile
import zlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

# Civilian traffic, and the escort destroyers and cruiser.
OUTPUTS = {'Transports.bin': [('clydesdale', 'ANCLYDE'), ('station', 'ANSPST')],
           'Capships.bin': [('gilgamesh', 'ANGILGA'), ('waterloo', 'ANWATER')]}
MIRRORED = {'ANCLYDE'}
LIGHTS = {'RNLGT', 'RNLT', 'SPOT', 'FIR2'}

def read3ds(d):
    """Materials in file order and the mesh objects of an old 3D Studio file."""
    mats, order, objs = {}, [], []
    def cstr(o):
        s = d.index(b'\0', o)
        return d[o:s].decode('latin1'), s + 1
    def color(o, e):
        while o < e:
            cid, ln = struct.unpack_from('<HI', d, o)
            if cid == 0x0011:
                return list(d[o+6:o+9])
            if cid == 0x0010:
                return [round(255*x) for x in struct.unpack_from('<3f', d, o+6)]
            o += ln
    def walk(o, e, ctx):
        while o < e:
            cid, ln = struct.unpack_from('<HI', d, o)
            b = o + 6
            if cid in (0x4D4D, 0x3D3D, 0x4100, 0xA200):
                walk(b, o+ln, ctx)
            elif cid == 0xAFFF:
                m = {'name': None, 'color': [180, 180, 180], 'map': None}
                walk(b, o+ln, m)
                mats[m['name']] = m
                order.append(m['name'])
            elif cid == 0xA000:
                ctx['name'] = cstr(b)[0]
            elif cid == 0xA020:
                ctx['color'] = color(b, o+ln)
            elif cid == 0xA300:
                ctx['map'] = cstr(b)[0]
            elif cid == 0x4000:
                name, s = cstr(b)
                ob = {'name': name}
                walk(s, o+ln, ob)
                if 'pos' in ob:
                    objs.append(ob)
            elif cid == 0x4110:
                n = struct.unpack_from('<H', d, b)[0]
                ctx['pos'] = struct.unpack_from('<%df' % (3*n), d, b+2)
            elif cid == 0x4140:
                n = struct.unpack_from('<H', d, b)[0]
                ctx['uv'] = struct.unpack_from('<%df' % (2*n), d, b+2)
            elif cid == 0x4120:
                n = struct.unpack_from('<H', d, b)[0]
                f = struct.unpack_from('<%dH' % (4*n), d, b+2)
                ctx['faces'] = [f[i*4:i*4+3] for i in range(n)]
                ctx['groups'] = []
                walk(b+2+8*n, o+ln, ctx)
            elif cid == 0x4150:
                n = len(ctx['faces'])
                ctx['smooth'] = struct.unpack_from('<%dI' % n, d, b)
            elif cid == 0x4130:
                name, s = cstr(b)
                k = struct.unpack_from('<H', d, s)[0]
                ctx['groups'].append((name, struct.unpack_from('<%dH' % k, d, s+2)))
            o += ln
    walk(0, len(d), {})
    return [mats[n] for n in order], objs

# The hull lettering is a planar projection through the whole hull, so it reads
# backwards on the port side. Give those faces their own vertices and flip U.
DECALS = {'TRANFRNT', 'TRANSBOD', 'TRANSBDG', 'TRANSWNG'}

def mirror_decals(ob, materials):
    pos, uv = list(ob['pos']), list(ob['uv'])
    names = [m['name'] for m in materials]
    for mname, faces in ob['groups']:
        if mname not in DECALS:
            continue
        us = [uv[2*i] for f in faces for i in ob['faces'][f]]
        flip = min(us) + max(us)
        for f in faces:
            a, b, c = ob['faces'][f]
            if pos[3*a] + pos[3*b] + pos[3*c] >= 0:
                continue
            new = []
            for i in (a, b, c):
                new.append(len(pos)//3)
                pos += pos[3*i:3*i+3]
                uv += [flip-uv[2*i], uv[2*i+1]]
            ob['faces'][f] = tuple(new)
    ob['pos'], ob['uv'] = pos, uv

# Textures are redrawn at SCALE x their 1991 size, with a matching height map.
SCALE = 8
# Window colour (palette index) on the bridge and walkway strips, lit at night.
WINDOWS = {'TRANBDG.BMP': (62,), 'TRANWLK.BMP': (62,)}
# Station discs are drawn as true circles rather than pixel staircases.
RINGS = {'STTOP.BMP', 'STGRN.BMP'}
# Subdivide an edge while its smooth midpoint sits more than CURVE x the model's
# size off the flat edge.
SUBDIVISIONS = 2
CURVE = .0004
# Faces that share a plane are lifted apart by LIFT x the model's size.
LIFT = .0004

# The Clydesdale's hull drums stop short of the green collar amidships, leaving
# open circular slits you can see through. Find boundary loops that face each
# other across a short gap and close each gap with a shallow recessed band.
GAP = .02
GAP_MATERIAL = {'ANCLYDE': 'TERGRN'}

def close_gaps(ob, material, extent):
    pos = np.array(ob['pos'], float).reshape(-1, 3)
    key = np.round(pos, 3)
    _, gid = np.unique(key, axis=0, return_inverse=True)
    gid = gid.ravel()
    first = {}
    for i, g in enumerate(gid):
        first.setdefault(g, i)
    count = {}
    for f in ob['faces']:
        for k in range(3):
            a, b = gid[f[k]], gid[f[(k+1) % 3]]
            e = (min(a, b), max(a, b))
            count[e] = count.get(e, 0) + 1
    adj = {}
    for (a, b), c in count.items():
        if c == 1:
            adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    loops, seen = [], set()
    for s in adj:
        if s in seen or len(adj[s]) != 2:
            continue
        loop, prev, v = [s], None, s
        seen.add(s)
        while True:
            nxt = [w for w in adj[v] if w != prev]
            if not nxt or len(adj[v]) != 2:
                loop = None; break
            prev, v = v, nxt[0]
            if v == s:
                break
            if v in seen:
                loop = None; break
            seen.add(v); loop.append(v)
        if loop and len(loop) >= 6:
            pts = pos[[first[g] for g in loop]]
            c = pts.mean(0)
            # Plane normal of the loop: the axis of the drum.
            n = np.linalg.svd(pts - c)[2][2]
            r = np.linalg.norm(pts - c - np.outer((pts - c) @ n, n), axis=1)
            if r.std() < .02 * r.mean():
                loops.append((loop, c, n, r.mean()))
    faces, uv, smooth = list(ob['faces']), list(ob['uv']), list(ob['smooth'])
    out = list(ob['pos'])
    added, used = [], set()
    for i, (la, ca, na, ra) in enumerate(loops):
        for j in range(i+1, len(loops)):
            lb, cb, nb, rb = loops[j]
            if i in used or j in used or len(la) != len(lb) or abs(ra - rb) > .01 * ra:
                continue
            if abs(abs(na @ nb) - 1) > 1e-3 or np.linalg.norm((cb - ca) - ((cb - ca) @ na) * na) > .01 * ra:
                continue
            if abs((cb - ca) @ na) > GAP * extent:
                continue
            used |= {i, j}
            axis = na if (cb - ca) @ na > 0 else -na
            u = pos[first[la[0]]] - ca; u -= (u @ axis) * axis; u /= np.linalg.norm(u)
            w = np.cross(axis, u)
            def ring(loop, c):
                p = pos[[first[g] for g in loop]] - c
                ang = np.arctan2(p @ w, p @ u)
                o = np.argsort(ang)
                return [loop[k] for k in o], ang[o]
            ra_, aa = ring(la, ca); rb_, ab = ring(lb, cb)
            # A shallow groove: in from both rims to a ring one twentieth deeper.
            depth = ra * .05
            mid = []
            for k, g in enumerate(ra_):
                p = pos[first[g]]
                q = (ca + cb) / 2 + (p - ca - ((p - ca) @ axis) * axis) * (1 - depth / ra)
                mid.append(len(out) // 3); out += q.tolist(); uv += [0., 0.]
            def vert(g):
                k = len(out) // 3; out.extend(pos[first[g]].tolist()); uv.extend([0., 0.]); return k
            A, B = [vert(g) for g in ra_], [vert(g) for g in rb_]
            n = len(A)
            for k in range(n):
                k1 = (k + 1) % n
                for x, y in ((A, mid), (mid, B)):
                    added += [(x[k], x[k1], y[k1]), (x[k], y[k1], y[k])]
    if added:
        # Point each new face out of the drum.
        P = np.array(out).reshape(-1, 3)
        for t in range(len(added)):
            a, b, c = added[t]
            nrm = np.cross(P[b] - P[a], P[c] - P[a])
            centre = P[[a, b, c]].mean(0)
            near = min(loops, key=lambda l: np.linalg.norm(centre - l[1]))
            radial = centre - near[1] - ((centre - near[1]) @ near[2]) * near[2]
            if nrm @ radial < 0:
                added[t] = (a, c, b)
        start = len(faces)
        faces += added; smooth += [0] * len(added)
        ob['groups'].append((material, tuple(range(start, len(faces)))))
        ob['pos'], ob['uv'], ob['faces'], ob['smooth'] = out, uv, faces, smooth
    return len(added)

# --- Textures ------------------------------------------------------------
def _blur(a, sigma):
    r = max(1, int(sigma*3))
    k = np.exp(-.5*(np.arange(-r, r+1)/sigma)**2).astype(np.float32)
    k /= k.sum()
    a = np.pad(a, ((r, r), (0, 0)), mode='wrap')
    a = sum(k[i]*a[i:i+a.shape[0]-2*r] for i in range(2*r+1))
    a = np.pad(a, ((0, 0), (r, r)), mode='wrap')
    return sum(k[i]*a[:, i:i+a.shape[1]-2*r] for i in range(2*r+1)).astype(np.float32)

def _up(a, size, blur):
    im = Image.fromarray(np.asarray(a, np.float32), 'F').resize(size, Image.BICUBIC)
    a = np.asarray(im)
    return _blur(a, blur) if blur else a

def _components(fill, line):
    h, w = fill.shape
    comp = -np.ones((h, w), int)
    n = 0
    for y in range(h):
        for x in range(w):
            if line[y, x] or comp[y, x] >= 0:
                continue
            stack = [(y, x)]
            comp[y, x] = n
            while stack:
                cy, cx = stack.pop()
                for ny, nx in ((cy+1, cx), (cy-1, cx), (cy, cx+1), (cy, cx-1)):
                    if 0 <= ny < h and 0 <= nx < w and comp[ny, nx] < 0 and not line[ny, nx] and fill[ny, nx] == fill[cy, cx]:
                        comp[ny, nx] = n
                        stack.append((ny, nx))
            n += 1
    return comp, n

def rebuild(img, S=8, seed=1, seam=.92, lit=(), rings=False, curves=0):
    """img: PIL palette image. Returns (albedo RGB, height L, glow L or None).
    curves: radius in old pixels over which painted areas are rounded, so that
    pixel staircases become smooth curves. Seams are then drawn on top."""
    pal = np.array(img.getpalette()[:768], np.float32).reshape(-1, 3)
    idx = np.array(img).astype(np.int32)
    h, w = idx.shape
    labels = np.unique(idx)
    # One-pixel strokes of any colour are seams or outlines; wider areas are panels.
    line = np.zeros_like(idx, bool)
    for c in labels:
        m = idx == c
        blk = m[:-1, :-1] & m[1:, :-1] & m[:-1, 1:] & m[1:, 1:]
        keep = np.zeros_like(m)
        keep[:-1, :-1] |= blk; keep[1:, :-1] |= blk; keep[:-1, 1:] |= blk; keep[1:, 1:] |= blk
        line |= m & ~keep
    # A colour drawn mostly as one-pixel strokes is a seam colour; draw it thinner.
    seamc = [c for c in labels if line[idx == c].mean() > .35]
    line = np.isin(idx, seamc)
    fill = idx
    W, H = w*S, h*S
    size = (W, H)
    drawn = None
    if rings:
        # Concentric seams: fit each ring's radius and arc, then draw it exactly
        # instead of upscaling the pixel staircase.
        inside = ~np.isin(idx, [c for c in labels if (pal[c] < 8).all()])
        yy, xx = np.nonzero(inside)
        cx, cy = (xx.min()+xx.max())/2, (yy.min()+yy.max())/2
        sy, sx = np.nonzero(line)
        r = np.hypot(sx-cx, sy-cy)
        th = np.arctan2(sy-cy, sx-cx)
        # Pixels continuing straight out along the radius belong to spokes, not rings.
        dx, dy = np.round(np.cos(th)).astype(int), np.round(np.sin(th)).astype(int)
        def seam_at(yv, xv):
            ok = (yv >= 0) & (yv < h) & (xv >= 0) & (xv < w)
            out = np.zeros(len(yv), bool)
            out[ok] = line[yv[ok], xv[ok]]
            return out
        spoke = seam_at(sy+dy, sx+dx) & seam_at(sy-dy, sx-dx)
        sy, sx, r, th = sy[~spoke], sx[~spoke], r[~spoke], th[~spoke]
        hist = np.bincount(np.round(r*2).astype(int))
        smooth = np.convolve(hist, [1, 2, 1], 'same')
        peaks = [k for k in range(2, len(smooth)-1) if smooth[k] >= smooth[k-1] and smooth[k] > smooth[k+1] and smooth[k] > 2.2*k/2]
        Y, X = np.mgrid[0:h*S, 0:w*S]
        RX, RY = (X+.5)/S-.5-cx, (Y+.5)/S-.5-cy
        RR, TT = np.hypot(RX, RY), np.arctan2(RY, RX)
        drawn = np.zeros((h*S, w*S), np.float32)
        ringcol = np.zeros((h*S, w*S), np.int32)
        taken = np.zeros_like(line)
        radii = []
        for k in peaks:
            R = k/2
            near = np.abs(r-R) < 1.0
            if near.sum() < 8:
                continue
            R = r[near].mean()
            radii.append(R)
            bins = np.zeros(180, bool)
            bins[((th[near]+np.pi)/(2*np.pi)*180).astype(int) % 180] = True
            bins = bins | np.roll(bins, 1) | np.roll(bins, -1)
            taken[sy[near], sx[near]] = True
            arc = bins[((TT+np.pi)/(2*np.pi)*180).astype(int) % 180]
            ink = np.clip(.5 - (np.abs(RR-R)-.36)*S/1.5, 0, 1) * arc
            col = np.bincount(idx[sy[near], sx[near]]).argmax()
            ringcol[ink > drawn] = col
            drawn = np.maximum(drawn, ink)
        # Leftover strokes running along a radius are spokes: draw them straight.
        left = line & ~taken
        seen = np.zeros_like(left)
        for y0 in range(h):
            for x0 in range(w):
                if not left[y0, x0] or seen[y0, x0]:
                    continue
                comp, stack = [], [(y0, x0)]
                seen[y0, x0] = True
                while stack:
                    y1, x1 = stack.pop(); comp.append((y1, x1))
                    for ddy in (-1, 0, 1):
                        for ddx in (-1, 0, 1):
                            y2, x2 = y1+ddy, x1+ddx
                            if 0 <= y2 < h and 0 <= x2 < w and left[y2, x2] and not seen[y2, x2]:
                                seen[y2, x2] = True; stack.append((y2, x2))
                cy_, cx_ = np.array(comp).T
                pr = np.hypot(cx_-cx, cy_-cy)
                if len(comp) < 3:
                    if np.min(np.abs(pr[:, None]-np.array(radii+[1e9])[None]), axis=1).max() < 1.6:
                        taken[cy_, cx_] = True
                    continue
                pts = np.stack([cx_, cy_], 1).astype(float)
                m0 = pts.mean(0)
                u, sv, vt = np.linalg.svd(pts-m0, full_matrices=False)
                ax = vt[0]
                minor = sv[1]/np.sqrt(len(comp))
                if minor > .55:
                    continue
                t = (pts-m0)@ax
                r0, r1 = t.min()-.5, t.max()+.5
                QX, QY = RX+cx-m0[0], RY+cy-m0[1]
                along = QX*ax[0]+QY*ax[1]
                across = np.abs(-QX*ax[1]+QY*ax[0])
                ink = np.clip(.5-(across-.36)*S/1.5, 0, 1)*np.clip((along-r0)*S/1.5+.5, 0, 1)*np.clip((r1-along)*S/1.5+.5, 0, 1)
                col = np.bincount(idx[cy_, cx_]).argmax()
                ringcol[ink > drawn] = col
                drawn = np.maximum(drawn, ink)
                taken[cy_, cx_] = True
        # Pixels the rings explain become plain fill before the generic upscale.
        p = np.pad(idx, 1, mode='edge')
        for _ in range(3):
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                nb = p[1+dy:1+dy+h, 1+dx:1+dx+w]
                sel = taken & ~np.isin(nb, seamc)
                idx = idx.copy(); idx[sel] = nb[sel]; taken &= ~sel
                p = np.pad(idx, 1, mode='edge')
        labels = np.unique(idx)
    cover = np.stack([_up(idx == c, size, S*.5)*(seam if c in seamc else 1) for c in labels])
    best = np.argmax(cover, axis=0)
    rgb = pal[labels[best]]
    srt = np.sort(cover, axis=0)
    edge = np.clip((srt[-1]-srt[-2])/.12, 0, 1) if len(labels) > 1 else 1
    del cover, srt
    if curves and seamc and len(seamc) < len(np.unique(idx)):
        under, todo = idx.copy(), line.copy()
        while todo.any():
            p, q = np.pad(under, 1, mode='edge'), np.pad(todo, 1, constant_values=True)
            done = np.zeros_like(todo)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                view = (slice(1+dy, 1+dy+h), slice(1+dx, 1+dx+w))
                take = todo & ~done & ~q[view]
                under[take] = p[view][take]; done |= take
            todo &= ~done
        fills = np.unique(under)
        area = fills[np.argmax(np.stack([_up(under == c, size, S*curves) for c in fills]), axis=0)]
        ink = np.stack([_up(idx == c, size, S*.72) for c in seamc])
        drawnseam = ink.sum(0) > .43
        chosen = np.where(drawnseam, np.array(seamc)[np.argmax(ink, axis=0)], area)
        rgb, best = pal[chosen], np.searchsorted(labels, chosen)
        # Panel seams stay a soft shade of the plate; only black outlines are solid.
        soft = drawnseam & (rgb.max(-1) > 70)
        rgb = np.where(soft[..., None], .5*rgb + .5*pal[area], rgb)
    elif curves and len(labels) > 1:
        best = np.argmax(np.stack([_up(idx == c, size, S*curves) for c in labels]), axis=0)
        rgb = pal[labels[best]]
    a = np.isin(labels[best], seamc).astype(np.float32)
    a = _blur(a, .6)
    if drawn is not None:
        rgb = rgb*(1-drawn[..., None]) + pal[ringcol]*drawn[..., None]
        a = np.maximum(a, drawn)
    rng = np.random.default_rng(seed)
    rand = random.Random(seed)
    # Each plate gets its own slight tone, smoothed so steps hide under the seams.
    comp, n = _components(fill, line)
    tone = rng.normal(0, .028, n+1)
    tmap = _up(tone[comp], size, S*.6)
    height = .62 - .5*_up(a, size, S*.12) - 0  # seams sunk
    height = np.asarray(height, np.float32)
    detail = np.zeros((H, W), np.float32)
    used = np.zeros_like(line)
    # Hatches and vents inside larger plates.
    ys, xs = np.nonzero(~line)
    boxes = {}
    for k in range(n):
        boxes[k] = []
    flat = comp.ravel()
    order = np.argsort(flat)
    for k in range(n):
        pass
    for k in range(n):
        sel = np.nonzero(comp == k)
        if len(sel[0]) < 40:
            continue
        y0, y1, x0, x1 = sel[0].min(), sel[0].max(), sel[1].min(), sel[1].max()
        for _ in range(1 + len(sel[0])//260):
            r = rand.random()
            bw, bh = rand.randint(3, 6), rand.randint(2, 5)
            if x1-x0-2 < bw or y1-y0-2 < bh:
                continue
            bx, by = rand.randint(x0+1, x1-bw), rand.randint(y0+1, y1-bh)
            if not (comp[by-1:by+bh+1, bx-1:bx+bw+1] == k).all() or used[by-1:by+bh+1, bx-1:bx+bw+1].any():
                continue
            used[by:by+bh, bx:bx+bw] = True
            X0, Y0, X1, Y1 = bx*S, by*S, (bx+bw)*S, (by+bh)*S
            if r < .45:      # access hatch: recessed outline, slightly darker plate
                t = max(2, S//4)
                detail[Y0:Y1, X0:X1] -= .05
                for sl in ((slice(Y0, Y0+t), slice(X0, X1)), (slice(Y1-t, Y1), slice(X0, X1)),
                           (slice(Y0, Y1), slice(X0, X0+t)), (slice(Y0, Y1), slice(X1-t, X1))):
                    detail[sl] -= .32
            elif r < .75:    # vent: short parallel grooves
                step = max(3, S//2)
                for yy in range(Y0, Y1, step*2):
                    detail[yy:yy+step, X0:X1] -= .28
            else:            # raised service plate with corner bolts
                detail[Y0:Y1, X0:X1] += .12
                b = max(2, S//4)
                for cy, cx in ((Y0+b, X0+b), (Y0+b, X1-2*b), (Y1-2*b, X0+b), (Y1-2*b, X1-2*b)):
                    detail[cy:cy+b, cx:cx+b] += .2
    detail = _blur(detail, .7)
    # Keep painted markings (non-seam small features) free of added hatches only where seams are.
    detail *= (1 - a)
    height = height + detail
    noise = _up(rng.normal(0, 1, (h*2, w*2)), size, S*.5)
    grain = rng.normal(0, 1, (H, W)).astype(np.float32)
    shade = 1 + tmap + .012*noise + .012*grain + .35*np.minimum(detail, 0)*.5 + .2*np.maximum(detail, 0)*.3
    rgb = np.clip(rgb*shade[..., None], 0, 255)
    height = np.clip(height + .02*noise, 0, 1)
    glow = None
    if lit:
        g = np.zeros((h, w), np.float32)
        for c in lit:
            g[idx == c] = 1
        glow = np.clip(_up(g, size, S*.2)*255, 0, 255).astype(np.uint8)
        glow = Image.fromarray(glow, 'L')
    return (Image.fromarray(rgb.astype(np.uint8), 'RGB'),
            Image.fromarray((height*255).astype(np.uint8), 'L'), glow)

# --- Geometry ------------------------------------------------------------
def tri_overlap_2d(a, b):
    # SAT for two 2D triangles (3x2 each); strict interior overlap
    for tri in (a, b):
        for i in range(3):
            e = tri[(i+1) % 3]-tri[i]; n = np.array([-e[1], e[0]])
            pa, pb = a@n, b@n
            if pa.max() <= pb.min()+1e-9*abs(n).sum() or pb.max() <= pa.min()+1e-9*abs(n).sum():
                return False
    return True

def coplanar_pairs(P, F, tol):
    p0, p1, p2 = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    n = np.cross(p1-p0, p2-p0); area = np.linalg.norm(n, axis=1)/2
    ok = area > 1e-9
    un = n/np.maximum(2*area, 1e-12)[:, None]
    d = np.einsum('ij,ij->i', un, p0)
    # canonical orientation for bucketing
    sgn = np.where((un[:, 0] > 1e-6) | ((abs(un[:, 0]) <= 1e-6) & ((un[:, 1] > 1e-6) | ((abs(un[:, 1]) <= 1e-6) & (un[:, 2] > 0)))), 1, -1)
    cn, cd = un*sgn[:, None], d*sgn
    key = np.concatenate([np.round(cn*200), np.round(cd/tol)[:, None]], 1).astype(np.int64)
    buckets = {}
    for i in np.nonzero(ok)[0]:
        buckets.setdefault(tuple(key[i]), []).append(i)
    pairs = []
    lo = np.minimum(np.minimum(p0, p1), p2); hi = np.maximum(np.maximum(p0, p1), p2)
    for idxs in buckets.values():
        if len(idxs) < 2:
            continue
        idxs = np.array(idxs)
        nrm = cn[idxs[0]]
        ax = np.argsort(np.abs(nrm))[:2]
        for ii in range(len(idxs)):
            i = idxs[ii]
            rest = idxs[ii+1:]
            if not len(rest): break
            m = (lo[rest] < hi[i]-1e-7).all(1) & (hi[rest] > lo[i]+1e-7).all(1)
            for j in rest[m]:
                A = np.stack([P[F[i, k]][ax] for k in range(3)]); B = np.stack([P[F[j, k]][ax] for k in range(3)])
                if tri_overlap_2d(A, B):
                    pairs.append((i, j, un[i]@un[j] < 0))
    return pairs, area, un


def lift_coplanar(P, F, eps):
    """Faces sharing a plane with another face flicker. Lift the smaller of two
    same-facing faces off the larger, and pull back-to-back faces apart."""
    pairs, area, un = coplanar_pairs(P, F, eps / 20)
    above, level = {}, np.zeros(len(F), int)
    for i, j, opposed in pairs:
        if opposed:
            level[i] = max(level[i], 1); level[j] = max(level[j], 1)
        else:
            top, base = (i, j) if area[i] < area[j] or (area[i] == area[j] and i > j) else (j, i)
            above.setdefault(top, []).append(base)
    for _ in range(4):
        for top, bases in above.items():
            level[top] = max(level[top], min(3, max(level[b] for b in bases) + 1))
    moved = np.nonzero(level)[0]
    if not len(moved):
        return P, F, np.arange(len(P))
    shift = (un[moved] * (level[moved] * eps)[:, None])
    key = {}
    P, F, src = list(P), F.copy(), list(range(len(P)))
    for f, d in zip(moved, shift):
        dk = tuple(np.round(d / eps * 4).astype(int))
        for c in range(3):
            v = F[f, c]
            k = (v, dk)
            if k not in key:
                key[k] = len(P)
                P.append(P[v] + d)
                src.append(src[v])
            F[f, c] = key[k]
    return np.array(P), F, np.array(src)

def engines(P, F, M, fire):
    """Centre and radius of each cluster of engine-glow faces."""
    sel = F[M == fire]
    if not len(sel):
        return []
    parent = {}
    def find(a):
        while parent.setdefault(a, a) != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    key = {}
    for t in sel:
        ks = [key.setdefault(tuple(np.round(P[v], 3)), len(key)) for v in t]
        for k in ks[1:]:
            parent[find(ks[0])] = find(k)
    groups = {}
    for t in sel:
        k = key[tuple(np.round(P[t[0]], 3))]
        groups.setdefault(find(k), set()).update(t.tolist())
    out = []
    for vs in groups.values():
        pts = P[list(vs)]
        c = pts.mean(0)
        r = np.linalg.norm(pts - c, axis=1).max()
        out.append([*c.tolist(), float(r)])
    return out

def corner_normals(P, F, smooth, tol):
    """Per-corner normals honouring 3D Studio smoothing groups. Returns (N (n,3,3), gid)."""
    key = np.round(P / tol).astype(np.int64)
    _, gid = np.unique(key, axis=0, return_inverse=True)
    gid = gid.ravel()
    p0, p1, p2 = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    fn = np.cross(p1 - p0, p2 - p0)
    ln = np.linalg.norm(fn, axis=1, keepdims=True)
    un = fn / np.maximum(ln, 1e-12)
    def ang(a, b, c):
        u, v = b - a, c - a
        cu = np.einsum('ij,ij->i', u, v) / np.maximum(np.linalg.norm(u, axis=1)*np.linalg.norm(v, axis=1), 1e-12)
        return np.arccos(np.clip(cu, -1, 1))
    angles = np.stack([ang(p0, p1, p2), ang(p1, p2, p0), ang(p2, p0, p1)], 1)
    G = gid[F]                       # (n,3) position group of each corner
    order = np.argsort(G.ravel(), kind='stable')
    flatg = G.ravel()[order]
    starts = np.searchsorted(flatg, np.arange(gid.max()+2))
    N = np.zeros((len(F), 3, 3))
    for g in range(gid.max()+1):
        cs = order[starts[g]:starts[g+1]]
        if len(cs) == 0:
            continue
        fs, ks = cs // 3, cs % 3
        sm = smooth[fs]
        w = un[fs] * angles[fs, ks][:, None]
        share = (sm[:, None] & sm[None, :]) != 0
        np.fill_diagonal(share, True)
        acc = share.astype(float) @ w
        N[fs, ks] = acc
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-12)
    bad = ~np.isfinite(N).all(2) | (np.linalg.norm(N, axis=2) < .5)
    N[bad] = np.repeat(un[:, None], 3, 1)[bad]
    return N, gid

def weld(F, N, UVidx):
    """Unique render vertices from (source vertex, normal). Returns vert table and faces."""
    q = np.round(N * 1000).astype(np.int64).reshape(-1, 3)
    src = F.reshape(-1)
    keys = np.concatenate([src[:, None], q], 1)
    uniq, inv = np.unique(keys, axis=0, return_inverse=True)
    inv = inv.ravel()
    first = np.zeros(len(uniq), int)
    first[inv[::-1]] = np.arange(len(inv))[::-1]
    return src[first], N.reshape(-1, 3)[first], inv.reshape(-1, 3)

def subdivide(P, N, UV, G, F, mats, eps, alpha=.75):
    """One pass: split edges whose smooth (Phong) midpoint leaves the flat edge by > eps."""
    nv = len(P)
    a = F.reshape(-1)
    b = np.roll(F, -1, 1).reshape(-1)
    ga, gb = G[a], G[b]
    swap = ga > gb
    lo, hi = np.where(swap, gb, ga), np.where(swap, ga, gb)
    na, nb = np.where(swap[:, None], N[b], N[a]), np.where(swap[:, None], N[a], N[b])
    pa, pb = np.where(swap[:, None], P[b], P[a]), np.where(swap[:, None], P[a], P[b])
    m = (pa + pb) / 2
    proj = lambda p, n: m - np.einsum('ij,ij->i', m - p, n)[:, None] * n
    d = alpha * ((proj(pa, na) + proj(pb, nb)) / 2 - m)
    ek = lo.astype(np.int64) * (G.max() + 1) + hi
    uk, einv = np.unique(ek, return_inverse=True)
    einv = einv.ravel()
    # Every side of a geometric edge must agree on the end normals, or the edge is hard.
    nn = np.concatenate([na, nb], 1)
    ref = np.zeros((len(uk), 6)); ref[einv] = nn
    agree = np.ones(len(uk), bool)
    np.logical_and.at(agree, einv, np.abs(nn - ref[einv]).max(1) < 2e-3)
    dist = np.zeros(len(uk)); np.maximum.at(dist, einv, np.linalg.norm(d, axis=1))
    split = agree & (dist > eps)
    side = split[einv]
    if not side.any():
        return P, N, UV, G, F, mats, 0
    # New vertex per (render a, render b) pair; shared position per geometric edge.
    rk = np.minimum(a, b).astype(np.int64) * nv + np.maximum(a, b)
    sel = np.nonzero(side)[0]
    ur, rinv = np.unique(rk[sel], return_inverse=True)
    rinv = rinv.ravel()
    newP = np.zeros((len(ur), 3)); newN = np.zeros((len(ur), 3)); newUV = np.zeros((len(ur), 2)); newG = np.zeros(len(ur), int)
    newP[rinv] = (m + d)[sel]
    nsum = N[a[sel]] + N[b[sel]]
    newN[rinv] = nsum / np.linalg.norm(nsum, axis=1, keepdims=True)
    newUV[rinv] = (UV[a[sel]] + UV[b[sel]]) / 2
    gmap = {e: i for i, e in enumerate(np.unique(einv[sel]))}
    newG[rinv] = np.array([gmap[e] for e in einv[sel]]) + G.max() + 1
    mid = -np.ones(len(a), int); mid[sel] = nv + rinv
    mid = mid.reshape(-1, 3)        # mid[:,k] splits edge (corner k -> corner k+1)
    out, om = [], []
    for f, (tri, mm, mt) in enumerate(zip(F, mid, mats)):
        s = mm >= 0
        c = s.sum()
        if c == 0:
            out.append(tri); om.append(mt); continue
        if c == 3:
            A, B, C = tri; m0, m1, m2 = mm
            out += [(A, m0, m2), (m0, B, m1), (m2, m1, C), (m0, m1, m2)]; om += [mt]*4; continue
        if c == 1:
            k = int(np.argmax(s))
        else:
            k = int(np.argmin(s)) + 1   # first split edge after the unsplit one
        A, B, C = tri[k % 3], tri[(k+1) % 3], tri[(k+2) % 3]
        m0, m1 = mm[k % 3], mm[(k+1) % 3]
        if c == 1:
            out += [(A, m0, C), (m0, B, C)]; om += [mt]*2
        else:
            out += [(m0, B, m1), (A, m0, m1), (A, m1, C)]; om += [mt]*3
    return (np.concatenate([P, newP]), np.concatenate([N, newN]), np.concatenate([UV, newUV]),
            np.concatenate([G, newG]), np.array(out), np.array(om), int(split.sum()))

# --- Surface detail -------------------------------------------------------
# Concordia's remake carries layered plating, recessed machinery, vents and lit
# windows. Lay the same kinds of parts over every flat face of the 1991 hulls.
# Each part: centre, normal, tangent, width, length, height, colour, kind.
PLATE, RECESS, BOX, RIB, WINDOW, MAST, DISC = range(7)

def planar_regions(P, F, gid, angle=.9995):
    """Connected faces that share one plane (to within about 2 degrees)."""
    p0, p1, p2 = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    n = np.cross(p1 - p0, p2 - p0)
    area = np.linalg.norm(n, axis=1) / 2
    un = n / np.maximum(2 * area, 1e-12)[:, None]
    G = gid[F]
    edges = {}
    for f in range(len(F)):
        for k in range(3):
            a, b = G[f, k], G[f, (k+1) % 3]
            edges.setdefault((min(a, b), max(a, b)), []).append(f)
    parent = list(range(len(F)))
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for fs in edges.values():
        for i in range(len(fs)):
            for j in range(i+1, len(fs)):
                a, b = fs[i], fs[j]
                if un[a] @ un[b] > angle:
                    d = abs((P[F[b, 0]] - P[F[a, 0]]) @ un[a])
                    if d < 1e-3 * np.sqrt(area[a] + area[b] + 1e-9):
                        parent[find(a)] = find(b)
    groups = {}
    for f in range(len(F)):
        if area[f] > 0:
            groups.setdefault(find(f), []).append(f)
    return list(groups.values()), un, area

def greebles(P, F, M, UV, gid, materials, albedo, extent, seed, style=None):
    """Parts laid over the flat faces of one model, as an (n, 16) float array."""
    rng = random.Random(seed)
    regions, un, area = planar_regions(P, F, gid)
    L = extent
    cell = .004 * L
    parts = []
    skip = {i for i, m in enumerate(materials) if m['name'] in LIGHTS or max(m['color']) < 40 and not m['map']}
    for faces in regions:
        faces = [f for f in faces if M[f] not in skip]
        if not faces:
            continue
        total = area[faces].sum()
        if total < (.03 * L) ** 2:
            continue
        nrm = un[faces[0]]
        # Panels run along the hull: the ship's length axis projected on the face.
        t = np.array([0., 0., 1.]) - nrm * nrm[2]
        if np.linalg.norm(t) < .3:
            t = np.array([1., 0., 0.]) - nrm * nrm[0]
        t /= np.linalg.norm(t)
        b = np.cross(nrm, t)
        origin = P[F[faces[0], 0]]
        tri = P[F[faces]] - origin                     # (k,3,3)
        T2 = np.stack([tri @ t, tri @ b], -1)          # (k,3,2)
        lo, hi = T2.reshape(-1, 2).min(0), T2.reshape(-1, 2).max(0)
        nu, nv = int((hi[0]-lo[0]) / cell) + 1, int((hi[1]-lo[1]) / cell) + 1
        if nu < 4 or nv < 4 or nu * nv > 250000:
            continue
        us, vs = lo[0] + (np.arange(nu)+.5)*cell, lo[1] + (np.arange(nv)+.5)*cell
        U, V = np.meshgrid(us, vs, indexing='ij')
        Q = np.stack([U.ravel(), V.ravel()], 1)
        inside = np.zeros(len(Q), bool)
        owner = -np.ones(len(Q), int)
        for k in range(len(faces)):
            a, bb, c = T2[k]
            v0, v1, v2 = c - a, bb - a, Q - a
            d00, d01, d11 = v0 @ v0, v0 @ v1, v1 @ v1
            d20, d21 = v2 @ v0, v2 @ v1
            den = d00 * d11 - d01 * d01
            if abs(den) < 1e-12:
                continue
            x = (d11 * d20 - d01 * d21) / den
            y = (d00 * d21 - d01 * d20) / den
            hit = (x >= -1e-6) & (y >= -1e-6) & (x + y <= 1 + 1e-6) & ~inside
            inside |= hit
            owner[hit] = k
        mask = inside.reshape(nu, nv)
        own = owner.reshape(nu, nv)
        # Keep a margin from the face's edges.
        m2 = mask.copy()
        m2[1:] &= mask[:-1]; m2[:-1] &= mask[1:]; m2[:, 1:] &= mask[:, :-1]; m2[:, :-1] &= mask[:, 1:]
        mask = m2
        if mask.sum() < 16:
            continue
        csum = np.pad(mask.astype(int).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        full = lambda i0, j0, i1, j1: csum[i1, j1] - csum[i0, j1] - csum[i1, j0] + csum[i0, j0] == (i1-i0)*(j1-j0)
        def colour(i, j):
            k = own[min(i, nu-1), min(j, nv-1)]
            if k < 0:
                return np.array(materials[M[faces[0]]]['color'], float) / 255
            f = faces[k]
            m = materials[M[f]]
            if m['map'] and m['name'] in albedo:
                # Barycentric UV of this cell in its triangle.
                a, bb, c = T2[k]
                q = np.array([us[min(i, nu-1)], vs[min(j, nv-1)]])
                mat = np.array([bb - a, c - a]).T
                try:
                    y, z = np.linalg.solve(mat, q - a)
                except np.linalg.LinAlgError:
                    y = z = 0
                uv = UV[F[f, 0]] * (1-y-z) + UV[F[f, 1]] * y + UV[F[f, 2]] * z
                img = albedo[m['name']]
                px = img.getpixel((int(uv[0] % 1 * img.width) % img.width, int((1 - uv[1] % 1) * img.height) % img.height))
                return np.array(px, float) / 255
            return np.array(m['color'], float) / 255
        def put(i0, j0, i1, j1, kind, h, rgb, lift=0.):
            cu, cv = lo[0] + (i0+i1)/2*cell, lo[1] + (j0+j1)/2*cell
            c = origin + t*cu + b*cv + nrm*lift
            parts.append([*c, *nrm, *t, (i1-i0)*cell, (j1-j0)*cell, h, *np.clip(rgb, 0, 1), kind])
        def leaf(i0, j0, i1, j1):
            w, l = (i1-i0)*cell, (j1-j0)*cell
            if style:
                spots = [colour(i, j) for i in np.linspace(i0, i1-1, 5).astype(int) for j in np.linspace(j0, j1-1, 5).astype(int)]
                quiet_leaf(style, rng, put, i0, j0, i1, j1, cell, L, spots, abs(nrm[1]) < .5)
                return
            base = colour((i0+i1)//2, (j0+j1)//2)
            r = rng.random()
            side = abs(nrm[1]) < .5
            if side and r < .12 and w > 6*cell and l < 4*cell:
                # A row of lit windows set in a dark band.
                put(i0, j0, i1, j1, PLATE, .0012*L, base*.55)
                n = int(w / (2.2*cell))
                for k in range(n):
                    a = i0 + (k+.5) * (i1-i0) / n
                    put(a-.35, j0+.3*(j1-j0), a+.35, j0+.7*(j1-j0), WINDOW, .0016*L, np.array([1, .8, .55]))
            elif r < .55:
                # Layered plating: a raised plate, sometimes with a second step.
                put(i0+.15, j0+.15, i1-.15, j1-.15, PLATE, (.0006+.0008*rng.random())*L, base*(.95+.1*rng.random()))
                if w > 5*cell and l > 5*cell and rng.random() < .4:
                    put(i0+1, j0+1, i1-1, j1-1, PLATE, .0022*L, base*(.96+.08*rng.random()))
            elif r < .75 and w > 3*cell and l > 3*cell:
                # Machinery in a recess.
                put(i0+.2, j0+.2, i1-.2, j1-.2, RECESS, .0008*L, base*.5)
                for _ in range(int(min(12, w*l/(cell*cell)/2))+1):
                    bw, bl = rng.uniform(.5, 2.5), rng.uniform(.5, 2.5)
                    a = rng.uniform(i0+.4, max(i0+.5, i1-.4-bw)); c = rng.uniform(j0+.4, max(j0+.5, j1-.4-bl))
                    grey = rng.choice([.3, .38, .46, .55])
                    put(a, c, min(i1-.3, a+bw), min(j1-.3, c+bl), BOX, rng.uniform(.002, .007)*L, np.array([grey, grey*1.02, grey*1.08]))
            elif r < .87 and (w > 3*cell or l > 3*cell):
                # Cooling ribs across the panel.
                put(i0+.2, j0+.2, i1-.2, j1-.2, RECESS, .0008*L, base*.55)
                along = w >= l
                n = int((w if along else l) / (.9*cell))
                for k in range(n):
                    a = (i0 if along else j0) + .4 + k*.9
                    if along:
                        put(a, j0+.4, a+.45, j1-.4, RIB, .0015*L, base*.85)
                    else:
                        put(i0+.4, a, i1-.4, a+.45, RIB, .0015*L, base*.85)
            elif r < .9 and nrm[1] > .7 and rng.random() < .2:
                # A mast or sensor post on an upper deck.
                put(i0+(i1-i0)/2-.3, j0+(j1-j0)/2-.3, i0+(i1-i0)/2+.3, j0+(j1-j0)/2+.3, MAST, rng.uniform(.008, .022)*L, np.array([.5, .52, .55]))
        def split(i0, j0, i1, j1, depth):
            w, l = i1-i0, j1-j0
            if w < 2 or l < 2:
                return
            if depth > 0 and max(w, l) > 6 and (rng.random() > .12 or not full(i0, j0, i1, j1)):
                along = w > l if rng.random() < .8 else w <= l
                if along and w > 3:
                    c = i0 + max(1, int(w * rng.uniform(.25, .75)))
                    split(i0, j0, c, j1, depth-1); split(c, j0, i1, j1, depth-1)
                    return
                if not along and l > 3:
                    c = j0 + max(1, int(l * rng.uniform(.25, .75)))
                    split(i0, j0, i1, c, depth-1); split(i0, c, i1, j1, depth-1)
                    return
            if full(i0, j0, i1, j1):
                leaf(i0, j0, i1, j1)
        split(0, 0, nu, nv, 12)
    return np.array(parts, np.float32).reshape(-1, 16)

def paint_class(c):
    """Kilrathi paint under a detail part: red markings, dark glass and outlines, metal or tan."""
    r, g, b = c
    if max(c) < .27:
        return 'dark'
    return 'red' if r > 1.9 * g else 'metal' if b > .9 * r else 'tan'

def one_paint(spots):
    """The plate colour when a part lies wholly inside one painted area, else None."""
    kinds = {paint_class(c) for c in spots}
    if len(kinds) > 1 or 'dark' in kinds:
        return None
    # The brightest samples are the plate itself; darker ones are its seams.
    spots = sorted(spots, key=sum)
    return np.array(spots[-3])

def quiet_leaf(style, rng, put, i0, j0, i1, j1, cell, L, spots, side):
    """Flat detail that respects painted markings: nothing crosses a claw mark,
    a band or a canopy, and plates and recesses stay close to the hull's tone."""
    base = one_paint(spots)
    w, l = i1-i0, j1-j0
    if base is None or rng.random() > style['fill']:
        return
    r = rng.random()
    if side and style['windows'] and r < .14 and w > 6 and l < 4:
        put(i0, j0, i1, j1, PLATE, .0012*L, base*.6)
        n = int(w / 2.2)
        for k in range(n):
            a = i0 + (k+.5) * w / n
            put(a-.35, j0+.3*l, a+.35, j0+.7*l, WINDOW, .0016*L, np.array(style['windows']))
    elif r < .72 or min(w, l) <= 3:
        put(i0+.15, j0+.15, i1-.15, j1-.15, PLATE, rng.uniform(.0005, .0012)*L, base*rng.uniform(.93, 1.04))
        if min(w, l) > 5 and rng.random() < .4:
            put(i0+1, j0+1, i1-1, j1-1, PLATE, .0018*L, base*rng.uniform(.94, 1.04))
    elif r < .86:
        put(i0+.2, j0+.2, i1-.2, j1-.2, RECESS, .0008*L, base*.72)
        for _ in range(int(min(9, w*l/3))+1):
            bw, bl = rng.uniform(.5, 2.2), rng.uniform(.5, 2.2)
            a, c = rng.uniform(i0+.4, max(i0+.5, i1-.4-bw)), rng.uniform(j0+.4, max(j0+.5, j1-.4-bl))
            put(a, c, min(i1-.3, a+bw), min(j1-.3, c+bl), BOX, rng.uniform(.0012, .003)*L, base*rng.uniform(.62, .95))
    else:
        put(i0+.2, j0+.2, i1-.2, j1-.2, RECESS, .0008*L, base*.7)
        for k in range(int(max(w, l) / .9)):
            a = (i0 if w >= l else j0) + .4 + k*.9
            box = (a, j0+.4, a+.45, j1-.4) if w >= l else (i0+.4, a, i1-.4, a+.45)
            if max(box[2] - i1, 0) == 0 and (w >= l or box[3] <= j1):
                put(*box, RIB, .0014*L, base*.92)

def quiet_part(style, rng, put, c, nrm, t, bt, size, sag, L, spots, side):
    """The same for curved hull."""
    base = one_paint(spots)
    if base is None or rng.random() > style['fill']:
        return
    r = rng.random()
    if r < .13:
        d = size * rng.uniform(.3, .55)
        put(c, nrm, t, d, d, sag + rng.uniform(.0005, .0011)*L, base*rng.uniform(.74, .86), DISC)
    elif r < .78:
        put(c, nrm, t, size*.92, size*rng.uniform(1, 1.6), sag + rng.uniform(.0004, .0009)*L, base*rng.uniform(.93, 1.04), PLATE)
    elif r < .92 or not (side and style['windows']):
        put(c, nrm, t, size, size*.8, sag + .0007*L, base*.7, RECESS)
        for k in range(5):
            put(c + t*(k-2)*size*.17, nrm, t, size*.09, size*.64, sag + .0011*L, base*.92, RIB)
    else:
        put(c, nrm, t, size*1.3, size*.45, sag + .001*L, base*.5, PLATE)
        for k in range(4):
            put(c + t*(k-1.5)*size*.3, nrm, t, size*.16, size*.22, sag + .0014*L, np.array(style['windows']), WINDOW)

def sample_albedo(materials, albedo, m, uv):
    mat = materials[m]
    if mat['map'] and mat['name'] in albedo:
        img = albedo[mat['name']]
        px = img.getpixel((int(uv[0] % 1 * img.width) % img.width, int((1 - uv[1] % 1) * img.height) % img.height))
        return np.array(px, float) / 255
    return np.array(mat['color'], float) / 255

def curved_greebles(P, N, F, M, UV, materials, albedo, extent, seed, style=None):
    """Parts over the curved hull (cylinders, domes, pods), following the surface."""
    rng = random.Random(seed)
    L = extent
    cell = .004 * L
    skip = {i for i, m in enumerate(materials) if m['name'] in LIGHTS or max(m['color']) < 40 and not m['map']}
    p0, p1, p2 = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    fn = np.cross(p1 - p0, p2 - p0)
    area = np.linalg.norm(fn, axis=1) / 2
    fn = fn / np.maximum(2 * area, 1e-12)[:, None]
    vn = N[F] / np.maximum(np.linalg.norm(N[F], axis=2, keepdims=True), 1e-9)
    curved = (np.einsum('fkc,fc->fk', vn, fn).min(1) < .9985) & (area > 0)
    curved &= ~np.isin(M, list(skip))
    idx = np.flatnonzero(curved)
    if not len(idx):
        return np.zeros((0, 16), np.float32)
    w = area[idx] / area[idx].sum()
    spacing = 5 * cell
    n = int(area[idx].sum() / spacing ** 2)
    taken = set()
    parts = []
    # Vertex buckets, to check that hull lies under every corner of a part.
    bucket = {}
    for i, key in enumerate(map(tuple, np.floor(P / spacing).astype(int))):
        bucket.setdefault(key, []).append(i)
    unit = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    def grounded(q, nrm, reach):
        k = np.floor(q / spacing).astype(int)
        near = [i for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1)
                for i in bucket.get((k[0]+dx, k[1]+dy, k[2]+dz), ())]
        if not near:
            return False
        d = np.linalg.norm(P[near] - q, axis=1)
        ok = (d < reach) & (unit[near] @ nrm > .9)
        return ok.any()
    def put(c, nrm, t, w_, l_, h, rgb, kind):
        parts.append([*c, *nrm, *t, w_, l_, h, *np.clip(rgb, 0, 1), kind])
    picks = np.random.default_rng(seed).choice(idx, size=n, p=w)
    for f in picks:
        a, b = rng.random(), rng.random()
        if a + b > 1:
            a, b = 1 - a, 1 - b
        bc = np.array([1 - a - b, a, b])
        c = bc @ P[F[f]]
        # Rows across the hull, so the parts read as ordered plating bands.
        along = np.array([0., 0., 1.])
        c = c + along * (np.round(c[2] / spacing) * spacing - c[2]) * (abs(bc @ vn[f] @ along) < .5)
        key = tuple(np.floor(c / spacing).astype(int))
        if key in taken:
            continue
        taken.add(key)
        nrm = bc @ vn[f]
        nrm /= np.linalg.norm(nrm)
        if nrm @ fn[f] < .97:
            # Near a hard edge the smoothed normal leans off the face: lie flat on it.
            nrm = fn[f]
        t = np.array([0., 0., 1.]) - nrm * nrm[2]
        if np.linalg.norm(t) < .3:
            t = np.array([1., 0., 0.]) - nrm * nrm[0]
        t /= np.linalg.norm(t)
        bt = np.cross(nrm, t)
        # How far the surface falls away over a part, from the local curvature.
        bend = max(np.linalg.norm(vn[f, k] - vn[f, 0]) / max(np.linalg.norm(P[F[f, k]] - P[F[f, 0]]), 1e-9) for k in (1, 2))
        size = spacing * rng.uniform(.6, 1.15)
        if bend * size > .14:
            size = .14 / bend
        if size < cell:
            continue
        # Shrink parts that would overhang an edge or stand off the curve.
        for _ in range(4):
            corners = [c + (t*su*.5 + bt*sv*.5) * size for su in (-1, 1) for sv in (-1.1, 1.1)]
            if all(grounded(q, nrm, .45*size) for q in corners):
                break
            size *= .7
        else:
            continue
        if size < cell:
            continue
        sag = bend * size * size / 8
        base = sample_albedo(materials, albedo, M[f], bc @ UV[F[f]])
        r = rng.random()
        lift = -sag
        if style:
            # Read the paint under the part from this face's own UV mapping.
            e1, e2 = P[F[f, 1]] - P[F[f, 0]], P[F[f, 2]] - P[F[f, 0]]
            solve = np.linalg.pinv(np.array([e1, e2]).T)
            spots = []
            for su in (-.5, 0, .5):
                for sv in (-.8, 0, .8):
                    y, z = solve @ (c + t*su*size + bt*sv*size - P[F[f, 0]])
                    spots.append(sample_albedo(materials, albedo, M[f], UV[F[f, 0]]*(1-y-z) + UV[F[f, 1]]*y + UV[F[f, 2]]*z))
            quiet_part(style, rng, put, c + nrm*lift, nrm, t, bt, size, sag, L, spots, abs(nrm[1]) < .6)
            continue
        if r < .72:
            if rng.random() < .2:
                d = size * rng.uniform(.35, .7)
                put(c + nrm*lift, nrm, t, d, d, sag + rng.uniform(.0006, .0014)*L, base*rng.uniform(.6, .8), DISC)
            else:
                put(c + nrm*lift, nrm, t, size*.92, size*rng.uniform(1, 2.2), sag + rng.uniform(.0004, .001)*L, base*rng.uniform(.95, 1.05), PLATE)
        elif r < .84:
            put(c + nrm*lift, nrm, t, size, size, sag + .0008*L, base*.55, RECESS)
            for _ in range(rng.randint(2, 4)):
                bw, bl = size*rng.uniform(.15, .4), size*rng.uniform(.15, .4)
                off = t*rng.uniform(-.3, .3)*size + bt*rng.uniform(-.3, .3)*size
                grey = rng.choice([.3, .38, .46, .55])
                put(c + off + nrm*lift, nrm, t, bw, bl, sag + rng.uniform(.0008, .0025)*L, np.array([grey, grey*1.02, grey*1.08]), DISC if rng.random() < .4 else BOX)
        elif r < .93:
            put(c + nrm*lift, nrm, t, size, size*.8, sag + .0008*L, base*.55, RECESS)
            for k in range(5):
                off = t*(k - 2)*size*.17
                put(c + off + nrm*lift, nrm, t, size*.09, size*.7, sag + .0012*L, base*.85, RIB)
        elif abs(nrm[1]) < .6:
            put(c + nrm*lift, nrm, t, size*1.4, size*.45, sag + .0012*L, base*.35, PLATE)
            for k in range(4):
                off = t*(k - 1.5)*size*.32
                put(c + off + nrm*lift, nrm, t, size*.16, size*.22, sag + .0016*L, np.array([1, .8, .55]), WINDOW)
    return np.array(parts, np.float32).reshape(-1, 16)

def ray_hits(P, F, extent):
    """Nearest hit along a ray against the hull, from a grid of triangle boxes."""
    tri = P[F]
    cell = .02 * extent
    lo = np.floor(tri.min(1) / cell).astype(int); hi = np.floor(tri.max(1) / cell).astype(int)
    grid = {}
    for t in range(len(F)):
        for x in range(lo[t, 0], hi[t, 0] + 1):
            for y in range(lo[t, 1], hi[t, 1] + 1):
                for z in range(lo[t, 2], hi[t, 2] + 1):
                    grid.setdefault((x, y, z), []).append(t)
    def cast(origins, direction, reach):
        """Distance to the first face along direction from each origin (inf if none within reach)."""
        ends = origins + direction * reach
        a = np.floor(np.minimum(origins, ends).min(0) / cell).astype(int)
        b = np.floor(np.maximum(origins, ends).max(0) / cell).astype(int)
        cand = set()
        for x in range(a[0], b[0] + 1):
            for y in range(a[1], b[1] + 1):
                for z in range(a[2], b[2] + 1):
                    cand.update(grid.get((x, y, z), ()))
        if not cand:
            return np.full(len(origins), np.inf)
        T = tri[list(cand)]
        e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
        p = np.cross(direction, e2)
        det = np.einsum('ij,ij->i', e1, p)
        ok = np.abs(det) > 1e-12
        inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
        s = origins[:, None, :] - T[None, :, 0]
        u = np.einsum('rij,ij->ri', s, p) * inv
        q = np.cross(s, e1[None])
        v = (q @ direction) * inv
        t = np.einsum('rij,ij->ri', q, e2) * inv
        hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t >= 0) & (t <= reach)
        return np.where(hit, t, np.inf).min(1)
    return cast

def seated(detail, P, F, extent):
    """Keep only parts with hull right under their centre and every corner.
    The parts are laid on the 1991 faces; where the hull was since rounded off, or
    a face lies hidden inside another, they would hang in space."""
    cast = ray_hits(P, F, extent)
    tol = .003 * extent
    keep = np.zeros(len(detail), bool)
    for i, d in enumerate(detail):
        c, n, t = d[:3].astype(float), d[3:6].astype(float), d[6:9].astype(float)
        b = np.cross(n, t)
        w, l, h = d[9] / 2 * .9, d[10] / 2 * .9, d[11]
        pts = np.array([c] + [c + t * su * w + b * sv * l for su in (-1, 1) for sv in (-1, 1)])
        above = h + tol
        dist = cast(pts + n * above, -n, above + 2 * tol) - above
        keep[i] = np.all(np.abs(dist) <= tol)
    return keep

def archive(folder, stem):
    """Materials, the single hull object and an image opener from a CIC zip."""
    z = zipfile.ZipFile(Path(folder) / (stem + '.zip'))
    files = {Path(n).name.upper(): n for n in z.namelist()}
    materials, objs = read3ds(z.read(files[stem + '.3DS']))
    assert len(objs) == 1, (stem, [o['name'] for o in objs])
    return materials, objs[0], lambda key: Image.open(io.BytesIO(z.read(files[key])))

def pack(folder, out, models, source=archive, styles={}, outlets=None, redraw=rebuild, quality=88):
    """styles: per-model paint-aware detailing. outlets: finds engine outlets
    where the model has no FIR2 material."""
    header, raw, images, image_ids = {'version': 2, 'models': []}, bytearray(), [], {}
    albedos = {}
    for name, stem in models:
        materials, ob, image = source(folder, stem)
        style = styles.get(name)
        if stem in MIRRORED:
            mirror_decals(ob, materials)
        if stem in GAP_MATERIAL:
            p0 = np.array(ob['pos']).reshape(-1, 3)
            print(stem, close_gaps(ob, GAP_MATERIAL[stem], (p0.max(0) - p0.min(0)).max()), 'faces close hull gaps')
        p = np.array(ob['pos'], float).reshape(-1, 3)
        # 3D Studio is Z-up with the bow on +Y; the game is Y-up with the bow on -Z.
        P = np.stack([-p[:, 0], p[:, 2], p[:, 1]], 1)
        UV = np.array(ob.get('uv') or (0.0,) * (2*len(P)), float).reshape(-1, 2)
        names = [x['name'] for x in materials]
        F, M = [], []
        for mname, faces in ob['groups']:
            for f in faces:
                F.append(ob['faces'][f]); M.append(names.index(mname))
        smooth = np.array(ob.get('smooth') or [1]*len(ob['faces']), np.int64)
        order = [f for _, faces in ob['groups'] for f in faces]
        assert len(set(order)) == len(ob['faces']), stem
        F, M, smooth = np.array(F), np.array(M), smooth[order]
        lo, hi = P.min(0), P.max(0)
        mid = (lo + hi) / 2
        extent = (hi - lo).max()
        fire = [m['name'] for m in materials].index('FIR2') if 'FIR2' in names else -1
        nozzles = [[*(np.array(e[:3]) - mid).tolist(), e[3]] for e in (outlets(name, P, F, M, names) if outlets else engines(P, F, M, fire))]
        P, F, src = lift_coplanar(P, F, extent * LIFT)
        UV = UV[src]
        N, gid = corner_normals(P, F, smooth, extent * 1e-5)
        src, N, F = weld(F, N, None)
        P, UV, G = P[src], UV[src], gid[src]
        flat = (P.copy(), F.copy(), M.copy(), UV.copy(), G.copy())
        # Round off curved hulls where the 1991 facets show.
        for _ in range(SUBDIVISIONS):
            P, N, UV, G, F, M, n = subdivide(P, N, UV, G, F, M, extent * CURVE)
        q = (hi - mid).max() / 32000
        n = len(P)
        raw += np.round((P - mid) / q).astype('<i2').tobytes()
        raw += np.round(N * 127).astype('i1').tobytes()
        raw += UV.astype('<f4').tobytes()
        parts = []
        for m in range(len(materials)):
            sel = F[M == m]
            if len(sel):
                raw += sel.astype('<u4').tobytes()
                parts.append([m, 3*len(sel)])
        mats, albedo_by_name = [], {}
        for m in materials:
            entry = {'name': m['name'], 'color': m['color'], 'map': -1, 'bump': -1, 'lit': -1, 'glow': m['name'] in LIGHTS}
            if m['map']:
                key = m['map'].upper()
                if key not in image_ids:
                    img = image(key)
                    albedo, height, lit = redraw(img, S=SCALE, seed=len(image_ids)+1, lit=WINDOWS.get(key, ()), rings=key in RINGS)
                    ids = {}
                    for kind, im in (('map', albedo), ('bump', height), ('lit', lit)):
                        if im is None:
                            continue
                        data = io.BytesIO()
                        im.save(data, 'JPEG', quality=quality if kind == 'map' else 85, optimize=True)
                        ids[kind] = len(images)
                        images.append(data.getvalue())
                    image_ids[key] = ids
                    albedos[key] = albedo.convert('RGB')
                entry.update(image_ids[key])
                if key in albedos:
                    albedo_by_name[m['name']] = albedos[key]
            mats.append(entry)
        fp, ff, fm, fuv, fg = flat
        detail = np.concatenate([
            greebles(fp, ff, fm, fuv, fg, materials, albedo_by_name, extent, seed=len(header['models'])+7, style=style),
            curved_greebles(P, N, F, M, UV, materials, albedo_by_name, extent, seed=len(header['models'])+11, style=style)])
        keep = seated(detail, P, F, extent)
        print(stem, (~keep).sum(), 'detail parts dropped off the hull')
        detail = detail[keep]
        detail[:, :3] -= mid
        raw += detail.astype('<f4').tobytes()
        header['models'].append({'name': name, 'source': stem + '.3DS', 'quantum': q, 'size': (hi - lo).tolist(),
                                 **({'livery': style['livery']} if style else {}),
                                 'vertices': n, 'parts': parts, 'materials': mats, 'engines': nozzles, 'detail': len(detail)})
        print(stem, len(detail), 'detail parts')
        print(stem, n, 'vertices', len(F), 'triangles')
    head = json.dumps(header, separators=(',', ':')).encode()
    body = zlib.compress(bytes(raw), 9)
    with open(out, 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + struct.pack('<I', len(body)) + body)
        for im in images:
            f.write(struct.pack('<I', len(im)) + im)
    print(out, len(head) + len(body) + sum(len(i) + 4 for i in images) + 8, 'bytes')

def main(folder):
    for out, models in OUTPUTS.items():
        pack(folder, out, models)

if __name__ == '__main__':
    main(sys.argv[1])
