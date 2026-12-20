"""python -m unittest discover -s tools

All fixtures are synthetic. Set WC2_GAMEDAT to a local GAMEDAT folder to also
check the decoder against the coordinate table in the alignment review.
"""
import contextlib
import io
import json
import os
import struct
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wc2_cockpits as wc2  # noqa: E402

PALETTE = bytes(v for i in range(256) for v in (i, 255 - i, i // 2)) + bytes(256)


def container(*parts, kind=0xC1):
    offset, table, body = 4 + 4 * len(parts), b'', b''
    for part in parts:
        table += struct.pack('<I', offset + len(body) | kind << 24)
        body += part
    return struct.pack('<I', offset + len(body)) + table + body


def shape(*spans, size=(320, 200), hotspot=(0, 0)):
    """Each span is (x, y, pixels) or (x, y, count, encoded bytes)."""
    (w, h), (left, top) = size, hotspot
    out = struct.pack('<4h', w - left - 1, left, top, h - top - 1)
    for x, y, *rest in spans:
        key = rest[0] << 1 | 1 if len(rest) == 2 else len(rest[0]) << 1
        out += struct.pack('<H2h', key, x, y) + rest[-1]
    return out + b'\0\0'


def layout(**words):
    raw = list(range(1000, 1000 + wc2.WORDS))
    for k, v in words.items():
        raw[int(k[1:])] = v
    return struct.pack('<%dh' % wc2.WORDS, *raw)


def cockpit(*layouts, view=None):
    part = container(view or shape((0, 0, b'\7')))
    return container(part, part, part, part, b'????', *(layouts or (layout(),)))


def read_png(data):
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    p, body, size = 8, b'', None
    while p < len(data):
        n, tag = struct.unpack_from('>I4s', data, p)
        chunk = data[p + 8:p + 8 + n]
        assert struct.unpack_from('>I', data, p + 8 + n)[0] == zlib.crc32(tag + chunk)
        if tag == b'IHDR':
            size = struct.unpack('>2I5B', chunk)
        elif tag == b'IDAT':
            body += chunk
        p += 12 + n
    rows, stride = zlib.decompress(body), size[0] * 4 + 1
    return size, [rows[y * stride + 1:(y + 1) * stride] for y in range(size[1])]


class Container(unittest.TestCase):
    def test_offsets_and_types(self):
        data = container(b'abc', b'defgh', kind=0xE0)
        self.assertEqual(wc2.read_container(data), [(0xE0, b'abc'), (0xE0, b'defgh')])

    def test_shared_offsets(self):
        data = struct.pack('<4I', 19, 16, 16, 18) + b'abc'
        self.assertEqual(wc2.read_container(data), [(0, b'ab'), (0, b'ab'), (0, b'c')])

    def test_rejects_malformed_tables(self):
        good = container(b'abc', b'defgh')
        bad = {
            'empty': b'',
            'wrong size': good + b'x',
            'truncated': good[:-1],
            'no table': struct.pack('<2I', 8, 4),
            'unaligned': struct.pack('<2I', 12, 9) + bytes(4),
            'table past end': struct.pack('<2I', 12, 4000) + bytes(4),
            'offset past end': struct.pack('<3I', 16, 12, 400) + bytes(4),
            'descending': struct.pack('<4I', 24, 16, 22, 20)[:16] + bytes(8),
            'into table': struct.pack('<3I', 16, 12, 4) + bytes(4),
        }
        for name, data in bad.items():
            with self.subTest(name), self.assertRaises(wc2.FormatError):
                wc2.read_container(data)


class Shape(unittest.TestCase):
    def test_literal_span_and_transparency(self):
        w, h, px, alpha = wc2.read_shape(shape((1, 1, b'\5\0\6'), size=(5, 3)))
        self.assertEqual((w, h), (5, 3))
        self.assertEqual(px, bytes(6) + b'\5\0\6' + bytes(6))
        # Color 0 that was written is opaque. Only unwritten pixels are clear.
        self.assertEqual(alpha, bytes(6) + b'\xff' * 3 + bytes(6))

    def test_run_length_span(self):
        # Repeat 9 four times, then copy 1 2 3, then repeat 8 once.
        encoded = bytes([4 << 1 | 1, 9, 3 << 1, 1, 2, 3, 1 << 1 | 1, 8])
        _, _, px, alpha = wc2.read_shape(shape((0, 0, 8, encoded), size=(9, 1)))
        self.assertEqual(px, b'\x09\x09\x09\x09\1\2\3\x08\0')
        self.assertEqual(alpha, b'\xff' * 8 + b'\0')

    def test_hotspot_shifts_spans(self):
        _, _, px, _ = wc2.read_shape(shape((-2, -1, b'\1'), (1, 0, b'\2'), size=(4, 2), hotspot=(2, 1)))
        self.assertEqual(px, b'\1\0\0\0\0\0\0\2')

    def test_rejects_malformed_spans(self):
        size = (4, 2)
        good = shape((0, 0, b'\1\2'), size=size)
        bad = {
            'no header': b'\0\0',
            'no end': good[:-2],
            'cut literal': good[:-3],
            'zero size': struct.pack('<4h', -1, 0, 0, 0) + b'\0\0',
            'huge size': struct.pack('<4h', 32767, 32767, 0, 0) + b'\0\0',
            'right edge': shape((3, 0, b'\1\2'), size=size),
            'left edge': shape((-1, 0, b'\1'), size=size),
            'below': shape((0, 2, b'\1'), size=size),
            'above': shape((0, -1, b'\1'), size=size),
            'empty span': shape((0, 0, 0, b''), size=size),
            'run past span': shape((0, 0, 2, b'\x07\1'), size=size),
            'empty run': shape((0, 0, 2, b'\0\0'), size=size),
            'cut run': shape((0, 0, 2, b''), size=size)[:-2],
        }
        for name, data in bad.items():
            with self.subTest(name), self.assertRaises(wc2.FormatError):
                wc2.read_shape(data)


class Layout(unittest.TestCase):
    def test_named_and_raw_values(self):
        data = layout(w111=-5, w112=137)
        out = wc2.read_layout(data)
        self.assertEqual(out['raw'], list(struct.unpack('<157h', data)))
        # Small negative numbers are positions. Only -99 and -98 mean absent.
        self.assertEqual(out['gauges']['radarCenter']['value'], [-5, 137])
        self.assertEqual(out['gauges']['rightVDU']['value'], [1107, 1108, 1109, 1110])
        self.assertEqual(out['gauges']['lockLamp']['value'], [1012, 1019])
        self.assertEqual(out['bars']['fuel']['value'], [1032, 1033, 1034, 1035])
        self.assertEqual(out['bars']['shieldAft']['value'], [1088, 1089, 1090, 1091])

    def test_absent_gauges(self):
        out = wc2.read_layout(layout(w103=-99, w104=-99, w105=-98, w106=-98, w12=-99))
        self.assertIsNone(out['gauges']['leftVDU']['value'])
        self.assertIsNone(out['gauges']['lockLamp']['value'])
        self.assertIsNotNone(out['gauges']['rightVDU']['value'])
        self.assertEqual(out['raw'][103:107], [-99, -99, -98, -98])

    def test_every_word_is_accounted_for_once(self):
        out = wc2.read_layout(layout())
        words = [i for g in (*out['gauges'].values(), *out['bars'].values()) for i in g['words']]
        words += [u['word'] for b in out['bars'].values() for u in b['unknown']]
        words += [u['word'] for u in out['unknown']]
        self.assertEqual(sorted(words), list(range(wc2.WORDS)))
        for u in out['unknown']:
            self.assertEqual(u['value'], out['raw'][u['word']])

    def test_uncertain_fields_are_marked(self):
        out = wc2.read_layout(layout())
        self.assertEqual({n for n, g in out['gauges'].items() if g['confidence'] == 'inferred'},
                         {'radarInner', 'fuelLabel', 'foreReadout', 'aftReadout'})
        self.assertEqual({n for n, b in out['bars'].items() if b['confidence'] == 'confirmed'},
                         {'fuel', 'guns'})

    def test_rejects_wrong_size(self):
        for data in (b'', layout()[:-1], layout() + b'\0'):
            with self.assertRaises(wc2.FormatError):
                wc2.read_layout(data)


class Cockpit(unittest.TestCase):
    def test_repeated_layouts_and_unknown_sections(self):
        _, out = wc2.read_cockpit(cockpit(layout(), layout()))
        self.assertEqual(out['layoutSections'], [5, 6])
        self.assertEqual(out['sections'][4], {'index': 4, 'type': 0xC1, 'bytes': 4, 'role': 'unknown'})

    def test_rejects_bad_ships(self):
        part = container(shape())
        bad = {
            'no layout': container(part, part, part, part, b'????'),
            'layouts disagree': cockpit(layout(), layout(w0=1)),
            'too few sections': container(part, layout()),
            'small view': cockpit(view=shape(size=(10, 10))),
            'WC1 compression': container(part, part, part, part, layout(), kind=1),
        }
        for name, data in bad.items():
            with self.subTest(name), self.assertRaises(wc2.FormatError):
                wc2.read_cockpit(data)


class Extract(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.game, self.out = Path(folder.name, 'GAMEDAT'), Path(folder.name, 'out')
        self.game.mkdir()
        (self.game / 'WC2PAL').write_bytes(PALETTE)
        (self.game / 'pcship.v00').write_bytes(cockpit(view=shape((1, 0, b'\7\0'))))

    def test_writes_transparent_pngs_and_json(self):
        wc2.extract(self.game, self.out)
        self.assertEqual({p.name for p in self.out.iterdir()},
                         {'ferret-%s.png' % v for v in wc2.VIEWS} | {'cockpit-layout.json'})
        size, rows = read_png((self.out / 'ferret-front.png').read_bytes())
        self.assertEqual(size, (320, 200, 8, 6, 0, 0, 0))
        self.assertEqual(rows[0][:16], bytes([0, 0, 0, 0, 7, 248, 3, 255, 0, 255, 0, 255, 0, 0, 0, 0]))
        self.assertFalse(any(rows[1]))
        data = json.loads((self.out / 'cockpit-layout.json').read_text('utf-8'))
        self.assertEqual(len(data['ships']['P-64C Ferret']['raw']), 157)
        self.assertEqual(len(data['missing']), 6)
        self.assertEqual(data['palette']['unknownBytes'], 256)

    def test_bad_ship_writes_nothing(self):
        (self.game / 'PCSHIP.V01').write_bytes(b'broken')
        with contextlib.redirect_stderr(io.StringIO()) as err:
            self.assertEqual(wc2.main([str(self.game), str(self.out)]), 1)
        self.assertIn('PCSHIP.V01', err.getvalue())
        self.assertFalse(self.out.exists())

    def test_rejects_unusable_folders(self):
        for out in (self.game, self.game / 'out'):
            with self.assertRaises(wc2.FormatError):
                wc2.extract(self.game, out)
        (self.game / 'WC2PAL').write_bytes(PALETTE[:767])
        with self.assertRaises(wc2.FormatError):
            wc2.extract(self.game, self.out)
        (self.game / 'WC2PAL').unlink()
        with self.assertRaises(wc2.FormatError):
            wc2.extract(self.game, self.out)


# Radar center, left screen, right screen, SET, KPS and fuel from the review.
REVIEW = {
    'P-64C Ferret': ([92, 137], None, [123, 99, 195, 161], [156, 168], [156, 177], [51, 168, 67, 197]),
    'F-44G Rapier II': ([103, 133], [0, 98, 72, 164], [246, 98, 318, 164], [104, 16], [201, 16], [135, 11, 184, 14]),
    'A-17D Broadsword': ([159, 133], [5, 133, 76, 196], [242, 133, 312, 196], [276, 121], [38, 121], [193, 120, 223, 148]),
    'F-54C Epee': ([159, 124], [56, 91, 129, 156], [189, 91, 262, 156], [234, 81], [88, 81], [230, 171, 260, 183]),
    'F-57A Sabre': ([159, 132], [6, 133, 76, 196], [242, 133, 312, 196], [256, 122], [57, 122], [201, 126, 231, 138]),
}


@unittest.skipUnless(os.environ.get('WC2_GAMEDAT'), 'WC2_GAMEDAT is not set')
class LocalGame(unittest.TestCase):
    def test_review_coordinates(self):
        with tempfile.TemporaryDirectory() as out:
            data = wc2.extract(os.environ['WC2_GAMEDAT'], out)
            self.assertEqual(data['missing'], [])
            self.assertEqual(len(list(Path(out).glob('*.png'))), 28)
        for ship, expected in REVIEW.items():
            g = data['ships'][ship]['gauges']
            found = [g[k]['value'] for k in ('radarCenter', 'leftVDU', 'rightVDU', 'setSpeed', 'kps')]
            found.append(data['ships'][ship]['bars']['fuel']['value'])
            with self.subTest(ship):
                self.assertEqual(tuple(found), expected)


if __name__ == '__main__':
    unittest.main()
