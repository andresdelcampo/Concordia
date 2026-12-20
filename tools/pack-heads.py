"""Pack CC0 MakeHuman hm08 heads, fitted accessories and eyelid morphs.

python tools/pack-heads.py <MakeHuman makehuman/data directory> <system assets CC0 zip>
Requires ImageMagick 7. Only the head and its UV islands are retained.
"""
from pathlib import Path
import struct
import subprocess
import sys
import zipfile

data = Path(sys.argv[1])
assets = zipfile.ZipFile(sys.argv[2])
output = zipfile.ZipFile('Heads.bin', 'w', compression=zipfile.ZIP_DEFLATED)
types = ['caucasian-female-young', 'asian-female-young', 'african-female-young',
         'caucasian-male-young', 'asian-male-young', 'african-male-young', 'caucasian-male-old']


def store(name, payload):
    item = zipfile.ZipInfo(name)
    item.compress_type = zipfile.ZIP_DEFLATED
    output.writestr(item, payload)


def mesh(lines):
    vertices, uv, faces = [], [], []
    for line in lines:
        if line.startswith('g helper-tights'):
            break
        if line.startswith('v '):
            vertices.append(tuple(map(float, line.split()[1:])))
        elif line.startswith('vt '):
            uv.append(tuple(map(float, line.split()[1:3])))
        elif line.startswith('f '):
            faces.append([tuple(int(i)-1 for i in p.split('/')[:2]) for p in line.split()[1:]])
    return vertices, uv, faces


def morph(points, path):
    result = points.copy()
    for line in path.read_text(encoding='utf8').splitlines():
        if line and line[0].isdigit():
            index, *delta = line.split()
            i = int(index)
            result[i] = tuple(a+float(b) for a, b in zip(result[i], delta))
    return result


def topology(key, uv, faces):
    # Split vertices only at texture seams. A 180 degree yaw faces the ship's -Z.
    ids = {}
    indices = []
    for face in faces:
        p = [ids.setdefault(pair, len(ids)) for pair in face]
        for j in range(2, len(p)):
            indices.extend((p[0], p[j-1], p[j]))
    store(key+'/index', struct.pack('<%dH' % len(indices), *indices))
    coords = []
    for _, t in ids:
        u, v = uv[t]
        if key == 'face':
            # Right 3/8 of the original map plus the neck and socket strips.
            if u < .625:
                u, v = (u-.25+.625, v) if u > .25 else (u+.625+.21, v+.36)
            u = (u-.625)/.375
        coords.extend((round(u*16384), round(v*16384)))
    store(key+'/uv', struct.pack('<%dh' % len(coords), *coords))
    return [i for i, t in ids]


def fit(lines, points, count):
    scale = [1., 1., 1.]
    result = []
    for line in lines:
        parts = line.split()
        if not parts:
            continue
        if parts[0] in ('x_scale', 'y_scale', 'z_scale'):
            a = 'xyz'.index(line[0])
            scale[a] = abs(points[int(parts[1])][a]-points[int(parts[2])][a])/float(parts[3])
        if parts[0].isdigit():
            if len(parts) == 1:
                result.append(points[int(parts[0])])
            else:
                p, q, r = (points[int(i)] for i in parts[:3])
                w, u, v, *offset = map(float, parts[3:])
                result.append(tuple(p[a]*w+q[a]*u+r[a]*v+offset[a]*scale[a] for a in range(3)))
            if len(result) == count:
                return result
    raise ValueError('incomplete fit')


def texture(name, path, width, crop=False):
    args = ['magick', '-']
    if crop:
        args += ['-resize', '2048x2048!', '(', '+clone', '-crop', '768x2048+1280+0', '+repage', ')',
                 '(', '-clone', '0', '-crop', '512x256+512+0', '+repage', ')',
                 '(', '-clone', '0', '-crop', '330x206+0+738', '+repage', '-repage', '+430+0', ')',
                 '-delete', '0', '-compose', 'Over', '-layers', 'flatten']
    args += ['-resize', str(width)+'x', '-strip', '-quality', '90', 'webp:-']
    store(name+'.webp', subprocess.run(args, input=assets.read(path), stdout=subprocess.PIPE, check=True).stdout)


base, uv, faces = mesh((data/'3dobjs/base.obj').read_text().splitlines())
head = topology('face', uv, [face for face in faces if min(base[i][1] for i, t in face) > 5.96])
pieces = {}
for path in ['eyes/low-poly', 'eyelashes/eyelashes01', 'eyebrows/eyebrow009', 'eyebrows/eyebrow005',
             'hair/bob02', 'hair/bob01', 'hair/ponytail01', 'hair/short01', 'hair/short02', 'hair/short04']:
    key = path.split('/')[1]
    stem = path+'/'+key
    vertices, uv, faces = mesh(assets.read(stem+'.obj').decode().splitlines())
    pieces[key] = (topology(key, uv, faces), assets.read(stem+'.mhclo').decode().splitlines(), len(vertices))
    if not path.startswith('eyes/'):
        texture(key, stem+('_diffuse' if path.startswith('hair/') else '')+'.png', 512 if path.startswith('hair/') else 256)
for name in ['blue', 'green', 'brown', 'grey']:
    texture(name, 'eyes/materials/'+name+'_eye.png', 256)

for variant, name in enumerate(types):
    race, sex, age = name.split('-')
    shape = morph(base, data/'targets/macrodetails'/(name+'.target'))
    blink = shape
    for side in ['left', 'right']:
        blink = morph(blink, data/'targets/expression/units'/race/('eye-'+side+'-closure.target'))
    # Same chin, crown and ear landmarks on every adult rig. Units are 10 microns.
    scale = 23500/(shape[881][1]-shape[791][1])
    center = (shape[962][2]+shape[5320][2])*.5
    def write(key, points, ids):
        values = []
        for i in ids:
            x, y, z = points[i]
            values.extend((round(-x*scale), round((y-shape[791][1])*scale)-3100, round((center-z)*scale)))
        store(key+'/'+str(variant), struct.pack('<%dh' % len(values), *values))

    write('face', shape, head)
    write('blink', blink, head)
    for key, (ids, lines, count) in pieces.items():
        if key.startswith(('bob','ponytail')) and sex == 'male' or key.startswith('short') and sex == 'female':
            continue
        write(key, fit(lines, shape, count), ids)
        if key == 'eyelashes01':
            write('lashBlink', fit(lines, blink, count), ids)
    folder = 'skins/'+age+'_'+race+'_'+sex+'/'
    texture(str(variant), next(n for n in assets.namelist() if n.startswith(folder) and n.endswith('.png')), 480, True)
    print(name, flush=True)
output.close()
