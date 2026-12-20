"""Convert Klavs' Waterloo from the user-supplied CIC archive. Requires Pillow.
The destroyers now use Origin's WC2 Gilgamesh (tools/pack-transports.py)."""
import io
import math
import struct
import zipfile
import zlib
from collections import defaultdict
from PIL import Image

def read(data, offset, fmt):
    return struct.unpack_from('<' + fmt, data, offset)

def waterloo(obj):
    tables = {'v': [], 'vt': [], 'vn': []}
    for line in obj:
        if not line.strip():
            continue
        tag, *items = line.decode('latin1').split()
        if tag in tables:
            tables[tag].append(tuple(map(float, items)))
        elif tag == 'f':
            face = []
            for item in items:
                vi, ti, ni = map(int, item.split('/'))
                face.append((*tables['v'][vi-1], *tables['vn'][ni-1], *tables['vt'][ti-1]))
            yield 0, face

def pack(faces, images, output):
    groups = defaultdict(list)
    for material, face in faces:
        for i in range(1,len(face)-1):
            a,b,c = face[0],face[i],face[i+1]
            x,y,z = (b[j]-a[j] for j in range(3))
            u,v,w = (c[j]-a[j] for j in range(3))
            normal = (y*w-z*v,z*u-x*w,x*v-y*u)
            if math.hypot(*normal)<1e-10:
                continue
            dot = sum(normal[j]*(a[j+3]+b[j+3]+c[j+3]) for j in range(3))
            groups[material].extend((a,c,b) if dot<0 else (a,b,c))
    data = bytearray()
    for material, vertices in sorted(groups.items()):
        unique = dict.fromkeys(vertices)
        ids = {v:i for i,v in enumerate(unique)}
        print(output,material,len(vertices)//3,'triangles',len(unique),'vertices')
        data.extend(struct.pack('<III',material,len(unique),len(vertices)))
        for x,y,z,a,b,c,u,v in unique:
            data.extend(struct.pack('<3h3b2f',round(x*100),round(y*100),round(z*100),
                                    round(a*127),round(b*127),round(c*127),u,v))
        data.extend(struct.pack('<%dI'%len(vertices),*(ids[v] for v in vertices)))
    # Prefix the geometry with a length, then append length-prefixed WebP maps.
    mesh = zlib.compress(data,9)[2:-4]
    with open(output,'wb') as out:
        out.write(struct.pack('<I',len(mesh)))
        out.write(mesh)
        for raw in images:
            image = Image.open(io.BytesIO(raw))
            image.thumbnail((4096,4096), Image.Resampling.LANCZOS)
            encoded = io.BytesIO()
            image.convert('RGB').save(encoded,'WEBP',quality=93)
            out.write(struct.pack('<I',encoded.tell()))
            out.write(encoded.getvalue())

with zipfile.ZipFile('klavs_waterloo.zip') as archive:
    with archive.open('Waterloo/Waterloo_Bake_bundled.obj') as obj:
        pack(waterloo(obj),
             [archive.read('Waterloo/imported_images/Watterloo_Diff.png')],'Waterloo.bin')
