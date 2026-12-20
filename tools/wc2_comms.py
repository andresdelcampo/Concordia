"""Build the comm-window video art from a local copy of Wing Commander II.

  py -3.11 tools/wc2_comms.py <GAMEDAT folder> <output folder> [upscayl resources folder]

Reads PEOPLE.V*, HELMET.V00, CLOSEUP.V00 and WC2PAL, enlarges every mouth and
eye picture four times with the installed Upscayl app, and writes comms.js.
The game folder is only read. Needs numpy, Pillow and Upscayl.
The project ships a copy as art/wc2-comms.js; a comms.js in the output
folder takes its place at build time.
"""
import base64
import io
import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from wc2_cockpits import read_container, read_palette, read_shape

MODEL = 'upscayl-standard-4x'
WIDTH, HEIGHT, SCALE = 142, 128, 4
HEADSET, HELMET = 5, 4  # sections of HELMET.V00, already in scene coordinates
# name: PEOPLE file, head and body frames, eye and mouth corners, headgear,
# headgear shift, left edge of the crop. Frame 7 is the resting eyes, 8 to 22
# are looks and the blink (9), 23 is the jaw line and 24 to 36 are the mouths.
CREW = {
    'Edmond': ('15', 0, 2, (108, 37), (109, 60), HEADSET, (3, 7), 80),
    'Angel': ('01', 0, 2, (108, 40), (112, 65), HEADSET, (1, 7), 80),
    'Sparks': ('07', 2, 2, (115, 38), (116, 57), None, (0, 0), 80),
    'Tolwyn': ('02', 0, 3, (143, 38), (127, 59), None, (0, 0), 80),
    'Hobbes': ('03', 0, 1, (101, 31), (91, 52), HELMET, (-8, -2), 54),
    'Spirit': ('14', 0, 1, (122, 31), (133, 52), HELMET, (12, -4), 72),
    'Stingray': ('04', 0, 1, (116, 36), (116, 60), HELMET, (4, 0), 62),
    'Jazz': ('06', 0, 1, (108, 35), (114, 58), HELMET, (0, 0), 62),
    'Doomsday': ('09', 0, 1, (131, 26), (136, 54), HELMET, (17, -6), 76),
    'Downtown': ('05', 0, 1, (124, 34), (118, 58), HELMET, (91, 0), 98),
    'Shadow': ('11', 0, 1, (117, 37), (117, 56), HELMET, (4, 0), 62),
    'Maverick': ('00', 0, 1, (115, 38), (116, 58), HELMET, (4, 0), 62),
}
MIRRORED = {'Downtown'}  # looks right, so the helmet is turned round
ROOMS = {'bridge': 21, 'command': 36, 'deck': 22, 'office': 2, 'observation': 7,
         'ferret': 14, 'rapier': 15, 'sabre': 16, 'broadsword': 17, 'epee': 18}


def shapes(path):
    """Return the pictures in each section as (palette indices, mask) arrays."""
    out = []
    for _, section in read_container(path.read_bytes(), path.name):
        frames = []
        try:
            parts = read_container(section, path.name)
        except ValueError:
            parts = []
        for _, data in parts:
            try:
                w, h, pixels, alpha = read_shape(data, path.name)
                frames.append((np.frombuffer(pixels, np.uint8).reshape(h, w),
                               np.frombuffer(alpha, np.uint8).reshape(h, w) > 0))
            except (ValueError, struct.error):
                frames.append(None)
        out.append(frames)
    return out


def paint(canvas, frame, palette, x=0, y=0):
    pixels, mask = frame
    h, w = pixels.shape
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, 320), min(y + h, HEIGHT)
    cut = np.s_[y0 - y:y1 - y, x0 - x:x1 - x]
    area, keep = canvas[y0:y1, x0:x1], mask[cut]
    area[keep, :3] = palette[pixels[cut]][keep]
    area[keep, 3] = 255


def used(frame):
    return frame is not None and frame[0].size > 9


def helmet(frame, palette, mirrored):
    """Remove the smeared name strip; the callsign is lettered on later."""
    pixels, mask = frame[0].copy(), frame[1]
    colour = palette.astype(int)
    strip = (colour[pixels][:, :, 0] > colour[pixels][:, :, 2] + 25)
    strip[32:] = False
    pixels[strip] = np.abs(colour - 30).sum(1).argmin()
    return (pixels[:, ::-1], mask[:, ::-1]) if mirrored else (pixels, mask)


def draw(name, frames, gear, palette, eye=7, mouth=24):
    _, head, body, eyes, lips, worn, shift, left = CREW[name]
    canvas = np.zeros((HEIGHT, 320, 4), np.uint8)
    for k in dict.fromkeys((head, body)):
        paint(canvas, frames[k], palette)
    for k in dict.fromkeys((7, eye)):
        paint(canvas, frames[k], palette, *eyes)
    for k in (23, mouth):
        paint(canvas, frames[k], palette, *lips)
    if worn:
        paint(canvas, gear[worn], palette, *shift)
    return canvas[:, left:left + WIDTH]


def flat(canvas):
    """Put a figure on near-black so the enlarger sees a clean outline."""
    return np.where(canvas[:, :, 3:] > 0, canvas[:, :, :3], np.array([12, 14, 20], np.uint8))


def webp(image):
    data = io.BytesIO()
    image.save(data, 'WEBP', quality=90, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(data.getvalue()).decode()


def patch(image, corner, size):
    """Cut a soft-edged eye or mouth picture and say where it belongs."""
    x, y = max(0, corner[0] * SCALE), max(0, corner[1] * SCALE)
    right = min(image.width, (corner[0] + size[0]) * SCALE)
    tile = image.crop((x, y, right, min(image.height, (corner[1] + size[1]) * SCALE)))
    soft = Image.new('L', tile.size, 0)
    ImageDraw.Draw(soft).rectangle((10, 10, tile.width - 11, tile.height - 11), fill=255)
    tile.putalpha(soft.filter(ImageFilter.GaussianBlur(4.5)))
    return tile, (x, y)


def letter(base, name):
    _, _, _, _, _, _, (dx, dy), left = CREW[name]
    x = (dx + 107 if name in MIRRORED else dx + 102) - left
    mask = Image.new('L', (300, 60), 0)
    font = ImageFont.truetype('ariblk.ttf', 30)
    ImageDraw.Draw(mask).text((150, 30), name.upper(), font=font, fill=220, anchor='mm')
    at = (x * SCALE - 150, (17 + dy) * SCALE - 30)
    base.paste(Image.new('RGB', mask.size, (226, 150, 34)), at, mask.filter(ImageFilter.GaussianBlur(.8)))


def build(source, target, upscayl):
    source, target, upscayl = Path(source).resolve(), Path(target).resolve(), Path(upscayl)
    if target == source or source in target.parents:
        raise ValueError('the output folder must be outside the game folder')
    palette = np.array([list(c) for c in read_palette((source / 'WC2PAL').read_bytes())], np.uint8)
    gear = {k: s[0] for k, s in enumerate(shapes(source / 'HELMET.V00')) if k in (HEADSET, HELMET)}
    closeups = shapes(source / 'CLOSEUP.V00')
    people = {n: shapes(source / ('PEOPLE.V' + c[0]))[0] for n, c in CREW.items()}
    states, masks = {}, {}
    with tempfile.TemporaryDirectory() as work:
        small, large = Path(work, 'small'), Path(work, 'large')
        small.mkdir(), large.mkdir()
        for name, frames in people.items():
            worn = dict(gear)
            worn[HELMET] = helmet(gear[HELMET], palette, name in MIRRORED)
            states[name] = {'eyes': [k for k in range(8, 23) if used(frames[k])],
                            'mouths': [k for k in range(24, 37) if used(frames[k])]}
            base = draw(name, frames, worn, palette)
            masks[name] = Image.fromarray(base[:, :, 3])
            Image.fromarray(flat(base)).save(small / f'{name}-base.png')
            for k in states[name]['eyes']:
                Image.fromarray(flat(draw(name, frames, worn, palette, eye=k))).save(small / f'{name}-eyes{k}.png')
            for k in states[name]['mouths']:
                Image.fromarray(flat(draw(name, frames, worn, palette, mouth=k))).save(small / f'{name}-mouths{k}.png')
        for room, k in ROOMS.items():
            canvas = np.zeros((HEIGHT, 320, 4), np.uint8)
            for side, frame in enumerate(closeups[k]):
                paint(canvas, frame, palette, 160 * side)
            Image.fromarray(canvas[:, 70:250, :3]).save(small / f'room-{room}.png')
        count = len(list(small.iterdir()))
        subprocess.run([str(upscayl / 'bin' / 'upscayl-bin.exe'), '-i', str(small), '-o', str(large),
                        '-n', MODEL, '-m', '../models', '-s', str(SCALE), '-f', 'png'],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if len(list(large.iterdir())) != count:
            raise ValueError('Upscayl did not enlarge every picture')

        def big(name):
            with Image.open(large / (name + '.png')) as image:
                return image.convert('RGB')
        size = (WIDTH * SCALE, HEIGHT * SCALE)
        art = {'format': 'wc2-comm-video', 'version': 1, 'width': size[0], 'height': size[1], 'crew': {}, 'rooms': {}}
        for name, frames in people.items():
            base = big(name + '-base')
            if CREW[name][5] == HELMET:
                letter(base, name)
            edge = masks[name].resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(3))
            base.putalpha(edge.point(lambda v: max(0, min(255, int((v - 120) * 3.2)))))
            left, entry, placed = CREW[name][7], {'eyes': {}, 'mouths': {}}, []
            x, y, row = 0, size[1], 0
            jaw = [max(frames[23][0].shape[k], frames[24][0].shape[k]) for k in (1, 0)]
            for kind, corner, extent in (('eyes', CREW[name][3], frames[7][0].shape[::-1]), ('mouths', CREW[name][4], jaw)):
                for k in states[name][kind]:
                    tile, at = patch(big(f'{name}-{kind}{k}'), (corner[0] - left, corner[1]), extent)
                    if x + tile.width > 2 * size[0]:
                        x, y, row = 0, y + row, 0
                    placed.append((tile, (x, y)))
                    entry[kind][k] = [x, y, *tile.size, *at]
                    x, row = x + tile.width, max(row, tile.height)
            atlas = Image.new('RGBA', (2 * size[0], y + row))
            atlas.paste(base, (0, 0))
            for tile, at in placed:
                atlas.paste(tile, at)
            entry['atlas'] = webp(atlas)
            art['crew'][name] = entry
        for room in ROOMS:
            art['rooms'][room] = webp(big('room-' + room).filter(ImageFilter.GaussianBlur(2.2)))
    target.mkdir(parents=True, exist_ok=True)
    out = target / 'comms.js'
    out.write_text('globalThis.WC2_COMMS=' + json.dumps(art, separators=(',', ':')) + '\n', encoding='utf-8')
    return out, count


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    path, total = build(sys.argv[1], sys.argv[2], *(sys.argv[3:] or [r'C:\Program Files\Upscayl\resources']))
    print(f'{total} pictures enlarged, {path} written ({path.stat().st_size / 1e6:.1f} MB)')
