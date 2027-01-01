"""Pack the Kilrathi ships of Wing Commander II.

Usage: python tools/pack-kilrathi.py path/to/folder [name ...]
Writes Kilrathi-fighters.bin (Sartha, Drakhri, Jalkehi, Grikath),
Kilrathi-elite.bin (K'tithrak Mang, Bloodfang, Strakha) and
Kilrathi-capships.bin (Dorkathi, Kamekh, Ralatha, Fralthra). The folder holds
ANKTITH, ANBLOOD, ANSTRAKH, ANSARTHA, ANDRAK, ANJALKE, ANGRI, ANDORK, ANKAMEKH and ANRAL.zip (Origin's own
models) from https://download.wcnews.com/files/wing2/3D/ and an unpacked
fralthra/ folder from https://download.wcnews.com/files/wing2/marc-fralthra.rar:
the CIC archive's ANFRAL.zip is empty, so the cruiser is Marc's fan model.
Requires Pillow and NumPy. Geometry, texture and detail code is shared with
pack-transports.py.
"""
import importlib.util
import sys
from pathlib import Path
import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location('transports', Path(__file__).with_name('pack-transports.py'))
wc2 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wc2)

OUTPUTS = {
    'Kilrathi-fighters.bin': [('sartha', 'ANSARTHA'), ('drakhri', 'ANDRAK'), ('jalkehi', 'ANJALKE'), ('grikath', 'ANGRI')],
    'Kilrathi-elite.bin': [('ktithrak', 'ANKTITH'), ('bloodfang', 'ANBLOOD'), ('strakha', 'ANSTRAKH')],
    'Kilrathi-capships.bin': [('dorkathi', 'ANDORK'), ('kamekh', 'ANKAMEKH'), ('ralatha', 'ANRAL'), ('fralthra', 'fralthra')],
}
fighter = {'livery': 'kilrathi', 'fill': .42, 'windows': None}
capital = {'livery': 'kilrathi', 'fill': .85, 'windows': (1, .56, .26)}
STYLES = {name: fighter if out == 'Kilrathi-fighters.bin' or name in ('bloodfang', 'strakha') else capital for out, models in OUTPUTS.items() for name, _ in models}
# The Dorkathi's cargo pods lost their textures; paint them in the hull's metal.
COLOURS = {'CARG1': [128, 126, 158], 'CARG2': [104, 102, 134], 'Material': [150, 149, 158],
           'SPOT': [255, 190, 110], 'LAMP2': [96, 205, 40], 'GLOW': [96, 205, 40]}

def source(folder, stem):
    if stem == 'fralthra':
        return fralthra(Path(folder) / stem)
    materials, ob, image = wc2.archive(folder, stem)
    for m in materials:
        if m['name'] in COLOURS and not m['map']:
            m['color'] = COLOURS[m['name']]
    return materials, ob, lambda key: bleed(image(key))

def bleed(img):
    """Grow the painted shape into the black surround, so its edge does not fringe."""
    a, pal = np.array(img), np.array(img.getpalette()[:768]).reshape(-1, 3)
    black = [i for i in np.unique(a) if (pal[i] < 6).all()]
    todo = np.zeros(a.shape, bool)
    edge = np.zeros(a.shape, bool); edge[[0, -1]] = edge[:, [0, -1]] = True
    todo |= edge & np.isin(a, black)
    while True:                          # flood in from the border
        p = np.pad(todo, 1)
        grown = (p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]) & np.isin(a, black)
        if (grown == todo).all():
            break
        todo = grown
    while todo.any() and not todo.all():
        p, q = np.pad(a, 1, mode='edge'), np.pad(todo, 1, constant_values=True)
        done = np.zeros(a.shape, bool)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = (slice(1+dy, 1+dy+a.shape[0]), slice(1+dx, 1+dx+a.shape[1]))
            take = todo & ~done & ~q[s]
            a[take] = p[s][take]; done |= take
        todo &= ~done
    # Fold the few in-between shades of drawn curves into the paint they came from.
    count = np.bincount(a.ravel(), minlength=len(pal))[:len(pal)]
    main = np.nonzero(count > np.where(pal.max(1) < 60, .0012, .012)[:256] * a.size)[0]
    for c in np.nonzero(count)[0]:
        if c not in main:
            a[a == c] = main[np.argmin(((pal[main].astype(float) - pal[c]) ** 2).sum(1))]
    out = Image.fromarray(a, 'P'); out.putpalette(img.getpalette())
    return out

def fralthra(folder):
    materials, objs = wc2.read3ds((folder / 'Fralthra.3ds').read_bytes())
    # The old format cut the names to twelve characters.
    for m in materials:
        m['map'] = m['map'].replace('althra0', 'Fralthra0') if m['map'].startswith('al') else m['map']
    ob = {'name': 'fralthra', 'pos': [], 'uv': [], 'faces': [], 'smooth': [], 'groups': []}
    groups = {}
    for i, o in enumerate(objs):
        base, first = len(ob['pos']) // 3, len(ob['faces'])
        ob['pos'] += o['pos']; ob['uv'] += o['uv']
        ob['faces'] += [tuple(v + base for v in f) for f in o['faces']]
        ob['smooth'] += o['smooth']
        for name, faces in o['groups']:
            groups.setdefault(name, []).extend(f + first for f in faces)
    ob['groups'] = list(groups.items())
    return materials, ob, lambda key: Image.open(folder / ('F' + key[1:].lower()))

def outlets(name, P, F, M, names):
    """Engine outlets: the lit discs at the stern, one for each nozzle."""
    if name == 'fralthra':
        return FRALTHRA_OUTLETS
    found = []
    if name == 'ktithrak':
        return []
    if name == 'strakha':
        mid = (P.min(0) + P.max(0)) / 2
        return [[*(mid + [x, -33.4, 50.4]), 14] for x in (-132.5, 132.5)]
    for x, y, z, r in sorted(wc2.engines(P, F, M, names.index('LAMP')), key=lambda e: -e[2]):
        if all(np.hypot(x - e[0], y - e[1]) > r for e in found):
            found.append([x, y, z, r])
    return found
# Marc's model paints its nozzles; these are their centres and radii.
FRALTHRA_OUTLETS = [[-2, 1, 5.45, .36], [2, 1, 5.45, .36], [0, -1.7, 5.45, .36], [0, -.05, 8.2, .75]]

def redraw(img, S=8, seed=1, lit=(), rings=False):
    """The 1991 bitmaps are redrawn at 8x; the Fralthra's sheets are sharp already."""
    if max(img.size) < 300:
        return wc2.rebuild(img, S=S, seed=seed, lit=lit, rings=rings, curves=1.15)
    rgb = img.convert('RGB')
    grey = np.asarray(rgb.convert('L'), np.float32) / 255
    return rgb, Image.fromarray((np.clip(.25 + grey * .7, 0, 1) * 255).astype(np.uint8), 'L'), None

def main(folder, only):
    for out, models in OUTPUTS.items():
        models = [m for m in models if not only or m[0] in only]
        if models:
            wc2.pack(folder, out, models, source=source, styles=STYLES, outlets=outlets, redraw=redraw, quality=80)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
