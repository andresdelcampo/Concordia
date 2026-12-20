"""Paint the Epee and the Broadsword in their Wing Commander II colours.

  py -3.11 tools/paint_variants.py <Fighters.bin> <output Fighters.bin>

Both fly on reshaped Rapier and Sabre hulls (see variant() in fighters.js) and
share their texture layout. This derives one texture for each from the base
paint, keeping panel lines and wear, and stores them as entries 4 and 5 of the
archive. It only reads entries 0 and 1, so it can run again on its own output.
Needs numpy and Pillow.
"""
import base64
import io
import json
import sys
import zlib

import numpy as np
from PIL import Image, ImageFilter

import paint_ferret
from paint_ferret import edge, star, surface

LUMA = np.array([.3, .59, .11])
WHITE, GREY = (158, 161, 168), (92, 96, 104)
RED, NAVY = (134, 17, 15), (24, 32, 84)
GREEN, DARK_GREEN, PALE_GREEN = (64, 80, 40), (46, 60, 29), (72, 88, 46)
LAVENDER, SLATE, BLUE = (142, 142, 170), (80, 82, 124), (30, 38, 132)
YELLOW = (214, 178, 32)


class Canvas:
    """Colours laid over the relief of the original paint."""

    def __init__(self, image, at):
        self.old = np.asarray(image, float)
        r, g, b = np.moveaxis(self.old, 2, 0)
        tone = self.old @ LUMA
        self.green = np.clip((g - np.maximum(r, b) - 6) / 10, 0, 1)
        self.marks = np.maximum(np.clip((np.minimum(r, g) - b - 45) / 25, 0, 1),
                                np.clip((b - r - 62) / 20, 0, 1))
        red = np.clip((r - np.maximum(g, b) - 50) / 25, 0, 1)
        # Divide the panels by their local brightness, so any old colour becomes
        # the same light base with its lines, soot and stencils still on it.
        # Detail that is black all around, such as the nozzles, stays as it was.
        soft = np.asarray(image.filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(12)), float) @ LUMA
        self.relief = np.clip(tone / np.maximum(soft, 34), .3, 1.14) ** 1.25
        # Broad stains of the old paint, faded, and some mottled wear.
        broad = np.asarray(Image.fromarray(soft.astype(np.uint8)).filter(ImageFilter.GaussianBlur(70)), float)
        noise = np.random.default_rng(7).uniform(0, 255, (64, 64)).astype(np.uint8)
        wear = np.asarray(Image.fromarray(noise).resize(image.size, Image.BICUBIC), float) / 255
        self.grime = np.clip(soft / np.maximum(broad, 34), .62, 1.1) ** .6 * (.86 + .2 * wear)
        flat = np.maximum(np.maximum(self.marks, red), 0)
        spread = np.asarray(Image.fromarray((flat * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)), float) / 255
        self.relief = self.relief * (1 - spread) + spread
        self.panel = np.clip((soft - 34) / 14, 0, 1)
        self.at = at
        self.bare = np.zeros_like(tone)  # where the original metal shows
        self.colour = np.zeros_like(self.old)

    def lay(self, colour, mask=1.):
        mask = np.broadcast_to(np.nan_to_num(np.clip(mask, 0, 1)), self.panel.shape)[..., None]
        self.colour = self.colour * (1 - mask) + np.array(colour, float) * mask

    def image(self):
        new = self.colour * (self.relief * self.grime)[..., None]
        new = new * self.panel[..., None] + self.old * (1 - self.panel[..., None])
        new = new * (1 - self.bare[..., None]) + self.old * self.bare[..., None]
        drawn = ~np.isnan(self.at[..., :1])
        return Image.fromarray(np.where(drawn, new, self.old).clip(0, 255).astype(np.uint8))


def chord(at, mask, low, high):
    """Position between the leading (0) and trailing (1) edge of a surface."""
    x, z = np.abs(at[..., 0]), at[..., 2]
    grid = np.linspace(low, high, 25)
    front, rear = [], []
    for a, b in zip(grid[:-1], grid[1:]):
        here = z[mask & (x >= a) & (x < b)]
        front.append(np.percentile(here, 1) if len(here) else np.nan)
        rear.append(np.percentile(here, 99) if len(here) else np.nan)
    mid = (grid[:-1] + grid[1:]) / 2
    fit = lambda v: np.polyval(np.polyfit(mid[~np.isnan(v)], v[~np.isnan(v)], 1), x)
    front, rear = fit(np.array(front)), fit(np.array(rear))
    return (z - front) / (rear - front)


def epee(image, at):
    """White nose, red spine and rays of red and white on every fin."""
    c = Canvas(image, at)
    x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
    c.lay(WHITE)
    nacelle = edge(x, 1.15, 3.5) * (y > -.35) * (z > .3)
    c.lay(GREY, nacelle)
    c.lay(GREY, y < -.75)
    c.lay(RED, nacelle * (edge(z, .3, 1.5) + edge(z, 4.6, 6.6)))
    c.lay(RED, edge(x, -1, .95) * (y > -.1) * edge(z, -2.9, 6.6))
    c.lay(RED, (y > -1) * (edge(z, -7.7, -7.2) + edge(z, -8.2, -7.95)))
    wing = (x > 3.6) & (x < 7.3) & (y < .4)
    t = chord(at, wing, 3.6, 7.3)
    c.lay(RED, wing * (edge(t, .12, .42, .02) + edge(t, .6, .86, .02)))
    tip = x >= 7.3
    s = (z - np.nanmean(z[tip])) / np.nanstd(z[tip]) + .3 * y
    c.relief = np.where(tip, .5 + .5 * c.relief, c.relief)
    c.lay(WHITE, tip)
    c.lay(RED, tip * (edge(s, -1.1, -.3, .02) + edge(s, .3, 1., .02)))
    fin = edge(y, 1.45, 99) * (x > 1.15) * (x < 4)
    c.lay(WHITE, fin)
    c.lay(RED, fin * (edge(z, -9, 6.6) + edge(z, 7.4, 8.2)))
    return c.image()


def broadsword(image, at):
    """Wing Commander II's Broadsword: olive drab hull, lavender wings banded in
    slate blue, red, white and blue on the nose, nacelles and tail fins."""
    c = Canvas(image, at)
    x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
    c.lay(GREEN)
    c.lay(DARK_GREEN, edge(y, -99, -.9) * (z > -3) * (x < 5))
    c.lay(PALE_GREEN, edge(x, 1.5, 3.3) * (y > -.6) * edge(z, 1.5, 99))
    # Red, white and blue round the nose, ahead of the canopy, and on the
    # nacelles' undersides.
    nose = (x < 2.6)
    c.lay(RED, nose * edge(z, -7.75, -7.25))
    c.lay(WHITE, nose * edge(z, -7.25, -6.8))
    c.lay(BLUE, nose * edge(z, -6.8, -6.3))
    belly = edge(y, -99, -.9) * edge(x, 1.6, 3.4)
    c.lay(RED, belly * (edge(z, 2.2, 3.4) + edge(z, 4.0, 5.2)))
    c.lay(WHITE, belly * edge(z, 3.4, 4.0))
    # Wings in pale lavender with slate bands along the span.
    wing = (x > 3.3) & (x < 8.0) & (y < 1.2)
    t = chord(at, wing, 3.3, 8.0)
    c.lay(LAVENDER, edge(x, 3.3, 8.0) * (y < 1.2))
    c.lay(SLATE, wing * (edge(t, .18, .3, .02) + edge(t, .46, .58, .02) + edge(t, .74, .86, .02)))
    c.lay(BLUE, wing * edge(t, .94, 1.2, .02))
    # Olive wingtips edged in blue, their pods capped in red.
    c.lay(BLUE, edge(x, 8.0, 8.35))
    c.lay(GREEN, edge(x, 8.35, 99))
    c.lay(RED, edge(x, 10.9, 99))
    # Tail fins: olive roots under diagonal bands of red, white and blue that
    # climb towards the rear, and a yellow star on each.
    tail = (x > 3.4) * edge(y, .95, 99)
    s = y - .35 * (z - 5)
    c.lay(GREEN, tail)
    c.lay(BLUE, tail * edge(s, 1.4, 1.8))
    c.lay(WHITE, tail * edge(s, 1.8, 2.2))
    c.lay(RED, tail * edge(s, 2.2, 99))
    c.lay(YELLOW, tail * star(z - 6.1, y - 1.15, .3))
    rim = np.minimum(np.hypot(x - 2, y + .87), np.hypot(x - 3.78, y + 1))
    c.bare = np.maximum(edge(rim, -1, .8) * (z > 5.6), (x < .7) & (z > 6.6)) * 1.
    return c.image()

if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    paint_ferret.SCALE = 1
    with open(sys.argv[1], 'rb') as f:
        archive = json.loads(zlib.decompress(f.read(), -15))
    archive = archive[:4]
    for base, paint in ((1, broadsword), (0, epee)):
        craft = archive[base]
        albedo = craft['mats']['']['albedo'].split(',')[1]
        image = Image.open(io.BytesIO(base64.b64decode(albedo))).convert('RGB')
        data = io.BytesIO()
        paint(image, surface(craft['parts'][0], image.width)).save(data, 'WEBP', quality=86, method=6)
        archive.append({'albedo': 'data:image/webp;base64,' + base64.b64encode(data.getvalue()).decode()})
    pack = zlib.compressobj(9, zlib.DEFLATED, -15)
    body = pack.compress(json.dumps(archive, separators=(',', ':')).encode()) + pack.flush()
    with open(sys.argv[2], 'wb') as f:
        f.write(body)
    print('%d bytes written' % len(body))
