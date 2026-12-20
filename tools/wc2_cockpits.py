"""Read the Wing Commander II cockpits from a local copy of the game.

  python tools/wc2_cockpits.py <GAMEDAT folder> <output folder>

Writes four transparent 320x200 PNGs per ship and cockpit-layout.json.
The game folder is only read. Needs Python 3.8 or later and no packages.
The PNGs are Origin/EA artwork: keep the output folder out of the repository.
The JSON schema is described in wc2_cockpits.md.
"""
import json
import struct
import sys
import zlib
from pathlib import Path

SHIPS = {
    'PCSHIP.V00': 'P-64C Ferret',
    'PCSHIP.V01': 'F-44G Rapier II',
    'PCSHIP.V02': 'A-17D Broadsword',
    'PCSHIP.V03': 'F-54C Epee',
    'PCSHIP.V04': 'F-57A Sabre',
    'PCSHIP.V15': 'A-18 Crossbow',
    'PCSHIP.V41': 'F-95 Morningstar',
}
VIEWS = ('front', 'side1', 'side2', 'rear')
WIDTH, HEIGHT = 320, 200
WORDS = 157
LAYOUT_SIZE = WORDS * 2
ABSENT = (-99, -98)  # The Ferret's missing left screen is -99, -99, -98, -98.

# name: (word indices, confidence). Confirmed fields land on a gauge or label
# that names them in the artwork. The Morningstar draws no lamp labels, so its
# lamps rest on the other six ships. Inferred fields fit the art, but nothing
# in the files states what they are.
FIELDS = {
    'radarCenter': ((111, 112), 'confirmed'),
    'radarInner': ((113, 114, 115, 116), 'inferred'),
    'leftVDU': ((103, 104, 105, 106), 'confirmed'),
    'rightVDU': ((107, 108, 109, 110), 'confirmed'),
    'setSpeed': ((99, 100), 'confirmed'),
    'kps': ((101, 102), 'confirmed'),
    'lockLamp': ((12, 19), 'confirmed'),
    'ejectLamp': ((13, 20), 'confirmed'),
    'autoLamp': ((14, 21), 'confirmed'),
    'fuelLabel': ((16, 23), 'inferred'),
    'foreReadout': ((95, 96), 'inferred'),
    'aftReadout': ((97, 98), 'inferred'),
}
# Eight records of eight words: mode, left, top, right, bottom, three unknowns.
# Fuel and gun power are labelled on several ships. Only the Ferret labels its
# shield and armor bars, so that order is inferred for the rest.
BARS = ('fuel', 'guns', 'armorFore', 'armorAft', 'armorPort', 'armorStarboard',
        'shieldFore', 'shieldAft')
BAR_START = 31


class FormatError(ValueError):
    """The input does not follow the expected file format."""


def unpack(fmt, data, offset, what):
    if offset < 0 or offset + struct.calcsize(fmt) > len(data):
        raise FormatError('%s is cut short at byte %d' % (what, offset))
    return struct.unpack_from(fmt, data, offset)


def read_container(data, what='container'):
    """Return [(type, bytes)] from a size-prefixed table of 24-bit offsets."""
    size, = unpack('<I', data, 0, what)
    if size != len(data):
        raise FormatError('%s says %d bytes but has %d' % (what, size, len(data)))
    end = unpack('<I', data, 4, what)[0] & 0xffffff
    if end < 8 or end % 4 or end > len(data):
        raise FormatError('%s has a bad first offset %d' % (what, end))
    entries = unpack('<%dI' % (end // 4 - 1), data, 4, what)
    starts = [e & 0xffffff for e in entries]
    if starts != sorted(starts) or starts[-1] >= len(data):
        raise FormatError('%s has offsets out of order or out of range' % what)
    # Entries may share an offset, so a section ends at the next larger one.
    ends = dict(zip(sorted(set(starts)), sorted(set(starts))[1:] + [len(data)]))
    return [(e >> 24, data[a:ends[a]]) for e, a in zip(entries, starts)]


def read_shape(data, what='shape'):
    """Return (width, height, palette indices, alpha). Unwritten pixels are clear."""
    right, left, top, bottom = unpack('<4h', data, 0, what)
    width, height = left + right + 1, top + bottom + 1
    if not (0 < width <= WIDTH and 0 < height <= HEIGHT):
        raise FormatError('%s has a bad size %dx%d' % (what, width, height))
    pixels, alpha = bytearray(width * height), bytearray(width * height)
    p = 8
    while True:
        key, = unpack('<H', data, p, what)
        p += 2
        if not key:
            return width, height, bytes(pixels), bytes(alpha)
        x, y = unpack('<2h', data, p, what)
        p += 4
        count, x, y = key >> 1, x + left, y + top
        if not count or x < 0 or y < 0 or x + count > width or y >= height:
            raise FormatError('%s has a span outside the picture' % what)
        run = bytearray()
        if key & 1:
            while len(run) < count:
                control, = unpack('<B', data, p, what)
                p += 1
                n, stored = control >> 1, 1 if control & 1 else control >> 1
                if not n or len(run) + n > count:
                    raise FormatError('%s has a bad run length' % what)
                run += unpack('%ds' % stored, data, p, what)[0] * (n if control & 1 else 1)
                p += stored
        else:
            run += unpack('%ds' % count, data, p, what)[0]
            p += count
        i = y * width + x
        pixels[i:i + count] = run
        alpha[i:i + count] = b'\xff' * count


def read_palette(data):
    """Return 256 RGB triples. Bytes after the first 768 have no known use."""
    if len(data) < 768:
        raise FormatError('WC2PAL has %d bytes, expected at least 768' % len(data))
    return [data[i:i + 3] for i in range(0, 768, 3)]


def read_layout(data):
    """Name the known gauges in a 314-byte table and keep all of its values."""
    if len(data) != LAYOUT_SIZE:
        raise FormatError('layout has %d bytes, expected %d' % (len(data), LAYOUT_SIZE))
    raw = struct.unpack('<%dh' % WORDS, data)
    used = set()

    def field(words, confidence):
        used.update(words)
        values = [raw[i] for i in words]
        return {'value': None if any(v in ABSENT for v in values) else values,
                'words': list(words), 'confidence': confidence}

    gauges = {name: field(*spec) for name, spec in FIELDS.items()}
    bars = {}
    for n, name in enumerate(BARS):
        i = BAR_START + 8 * n
        bars[name] = field(range(i + 1, i + 5), 'confirmed' if n < 2 else 'inferred')
        bars[name]['unknown'] = [{'word': k, 'value': raw[k]} for k in (i, i + 5, i + 6, i + 7)]
        used.update(range(i, i + 8))
    return {'gauges': gauges, 'bars': bars,
            'unknown': [{'word': i, 'value': v} for i, v in enumerate(raw) if i not in used],
            'raw': list(raw)}


def read_cockpit(data, what='PCSHIP'):
    """Return ([four view shapes], layout dictionary) for one ship file."""
    sections = read_container(data, what)
    if len(sections) < 5:
        raise FormatError('%s has %d sections, expected four views and a layout' % (what, len(sections)))
    if any(kind == 1 for kind, _ in sections):
        raise FormatError('%s is compressed, which is the Wing Commander I format' % what)
    views = []
    for (_, section), view in zip(sections, VIEWS):
        label = '%s %s view' % (what, view)
        shape = read_shape(read_container(section, label)[0][1], label)
        if shape[:2] != (WIDTH, HEIGHT):
            raise FormatError('%s is %dx%d, expected %dx%d' % (label, *shape[:2], WIDTH, HEIGHT))
        views.append(shape)
    found = [i for i, (_, s) in enumerate(sections) if i >= 4 and len(s) == LAYOUT_SIZE]
    if not found:
        raise FormatError('%s has no %d-byte layout' % (what, LAYOUT_SIZE))
    if len({sections[i][1] for i in found}) > 1:
        raise FormatError('%s has layouts that disagree' % what)
    layout = read_layout(sections[found[0]][1])
    layout['layoutSections'] = found
    layout['sections'] = [
        {'index': i, 'type': kind, 'bytes': len(s),
         'role': 'view' if i < 4 else 'layout' if i in found else 'unknown'}
        for i, (kind, s) in enumerate(sections)]
    return views, layout


def png(shape, palette):
    """Encode a shape as an RGBA PNG."""
    width, height, pixels, alpha = shape
    rows = bytearray()
    for y in range(height):
        rows.append(0)
        for i in range(y * width, (y + 1) * width):
            rows += palette[pixels[i]] + b'\xff' if alpha[i] else b'\0\0\0\0'

    def part(tag, body):
        return struct.pack('>I', len(body)) + tag + body + struct.pack('>I', zlib.crc32(tag + body))
    return (b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>2I5B', width, height, 8, 6, 0, 0, 0)) +
            part(b'IDAT', zlib.compress(bytes(rows), 9)) + part(b'IEND', b''))


def to_json(value, indent=0):
    """Indent objects, but keep leaf objects and lists of numbers on one line."""
    pad = ' ' * (indent + 1)
    if isinstance(value, dict) and any(isinstance(v, (dict, list)) and v for v in value.values()):
        if 'words' not in value:
            body = [pad + json.dumps(k) + ': ' + to_json(v, indent + 1) for k, v in value.items()]
            return '{\n' + ',\n'.join(body) + '\n' + ' ' * indent + '}'
    if isinstance(value, list) and value and isinstance(value[0], dict):
        return '[\n' + ',\n'.join(pad + json.dumps(v) for v in value) + '\n' + ' ' * indent + ']'
    return json.dumps(value)


def extract(source, target):
    """Decode every ship first, then write, so bad input leaves no partial set."""
    source, target = Path(source).resolve(), Path(target).resolve()
    if not source.is_dir():
        raise FormatError('%s is not a folder' % source)
    if target == source or source in target.parents:
        raise FormatError('the output folder must be outside the game folder')
    files = {p.name.upper(): p for p in source.iterdir() if p.is_file()}
    if 'WC2PAL' not in files:
        raise FormatError('WC2PAL is missing from %s' % source)
    pal = files['WC2PAL'].read_bytes()
    palette = read_palette(pal)
    ships, images, missing = {}, {}, []
    for file, name in SHIPS.items():
        if file not in files:
            missing.append(file)
            continue
        views, layout = read_cockpit(files[file].read_bytes(), file)
        slug = name.split()[1].lower()
        names = {view: '%s-%s.png' % (slug, view) for view in VIEWS}
        images.update((names[v], png(shape, palette)) for v, shape in zip(VIEWS, views))
        ships[name] = {'file': file, 'views': names, **layout}
    if not ships:
        raise FormatError('no Wing Commander II PCSHIP files in %s' % source)
    document = {
        'format': 'wc2-cockpit-layout', 'version': 1,
        'space': {'width': WIDTH, 'height': HEIGHT, 'rectangles': 'left, top, right, bottom, inclusive'},
        'absent': list(ABSENT), 'missing': missing,
        'palette': {'file': 'WC2PAL', 'bytes': len(pal), 'unknownBytes': len(pal) - 768},
        'uncertain': ['side1 and side2 are the two side views, but which is left is not proven'],
        'ships': ships}
    target.mkdir(parents=True, exist_ok=True)
    for name, data in images.items():
        (target / name).write_bytes(data)
    (target / 'cockpit-layout.json').write_text(to_json(document) + '\n', encoding='utf-8')
    return document


def main(args):
    if len(args) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    try:
        document = extract(*args)
    except (FormatError, OSError) as e:
        print('error: %s' % e, file=sys.stderr)
        return 1
    for file in document['missing']:
        print('missing: %s (%s)' % (file, SHIPS[file]), file=sys.stderr)
    print('%d ships, %d views and cockpit-layout.json written to %s' %
          (len(document['ships']), 4 * len(document['ships']), args[1]))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
