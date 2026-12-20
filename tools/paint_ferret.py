"""Repaint the Ferret in its Wing Commander II colours.

  py -3.11 tools/paint_ferret.py <original Fighters.bin> <output Fighters.bin>

The supplied airframe wears grey and blue squadron paint. This turns the hull
white and the blue trim red, and adds the red nose bands, wingtip bands and
wing stars of the game's P-64. Markings are placed by position on the hull, so
they follow the shape. Run it on the original file (commit d1f7018), not twice.
Needs numpy and Pillow.
"""
import base64
import io
import json
import sys
import zlib

import numpy as np
from PIL import Image, ImageFilter

FERRET, SCALE = 2, .72  # SCALE matches fighters.js
RED = np.array([186, 22, 20.])
WHITE = np.array([1.0, 1.005, 1.035])


def surface(part, size):
    """Return the hull position under every texel, NaN where nothing is drawn."""
    n = part['n']
    raw = zlib.decompress(base64.b64decode(part['bytes']), -15)
    data = np.frombuffer(raw[:n * 16], np.int16).reshape(-1, 8).astype(float)
    faces = np.frombuffer(raw[n * 16:], np.uint32).reshape(-1, 3)
    at = data[:, :3] / 2048 * SCALE
    at -= (at.min(0) + at.max(0)) / 2
    uv = data[:, 6:] / 8192 * size
    out = np.full((size, size, 3), np.nan, np.float32)
    for f in faces:
        a, b, c = uv[f]
        x0, y0 = np.maximum(np.floor(uv[f].min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(uv[f].max(0)).astype(int) + 2, size)
        area = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(area) < 1e-6:
            continue
        x, y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / area
        v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / area
        w = 1 - u - v
        inside = (u >= -.02) & (v >= -.02) & (w >= -.02)
        tile = out[y0:y1, x0:x1]
        tile[inside] = (u[..., None] * at[f[0]] + v[..., None] * at[f[1]] + w[..., None] * at[f[2]])[inside]
    # Bleed over the seams so filtering never picks up the old background.
    for _ in range(4):
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            near = np.roll(out, step, axis)
            out = np.where(np.isnan(out), near, out)
    return out


def edge(value, low, high, soft=.008):
    """1 inside low..high, with a soft edge of about a texel."""
    return np.clip((value - low) / soft + .5, 0, 1) * np.clip((high - value) / soft + .5, 0, 1)


def star(x, y, size):
    """Long four-point cross over a shorter diagonal one."""
    def cross(u, v, length, width):
        u, v = np.abs(u), np.abs(v)
        arm = lambda p, q: np.clip((width * (1 - p / length) - q) / .008 + .5, 0, 1) * (p < length)
        return np.maximum(arm(u, v), arm(v, u))
    k = np.sqrt(.5)
    return np.maximum(cross(x, y, size, size * .17), cross((x + y) * k, (x - y) * k, size * .58, size * .1))


def repaint(image, at):
    old = np.asarray(image, float)
    x, y, z = np.abs(at[..., 0]), at[..., 1], at[..., 2]
    r, g, b = old[..., 0], old[..., 1], old[..., 2]
    tone = old @ np.array([.3, .59, .11])
    blue = np.clip((b - r - 36) / 12, 0, 1) * np.clip((92 - tone) / 14, 0, 1)
    tan = np.clip((r - b - 38) / 18, 0, 1) * (z < -2)
    # Lift the painted panels to white but leave soot, vents and stencils dark.
    wing = np.hypot(x, y)
    stencil = edge(np.hypot(wing - 2.2, z - 3.22), -1, .31) * (x > 1.4)
    smooth = np.asarray(image.filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(14)), float) @ np.array([.3, .59, .11])
    tone = tone * (1 - stencil) + np.maximum(smooth, 128) * stencil
    # The bare metal nose cone is darker than the panels, but white in the game.
    cone = np.clip((-3.0 - z) / .1, 0, 1) * (tone > 55)
    tone = tone * (1 - cone) + 132 * tone / np.maximum(smooth, 60) * cone
    white = np.where(tone < 70, tone, 70 + (tone - 70) * 1.62)
    panel = np.clip((tone - 60) / 30, 0, 1)
    strong = np.clip((np.maximum(r, b) - np.minimum(r, b) - 60) / 20, 0, 1) * (1 - blue) * (1 - tan)
    new = np.clip(white, 0, 222)[..., None] * WHITE
    new = new * panel[..., None] + old * (1 - panel[..., None])
    new = new * (1 - strong[..., None]) + old * strong[..., None]
    # Red markings keep the wear and shading of the panel below them.
    shade = np.clip(tone / 140, .55, 1.12)
    bands = edge(z, -4.62, -3.98) + edge(z, -3.64, -3.2)
    tips = (edge(wing, 3.36, 9) + edge(wing, 3.08, 3.24)) * (x > 1.7)
    emblem = star(wing - 2.6, z - 2.84, .5) * (x > 1.9)
    red = np.clip(np.maximum.reduce([blue * (x <= 1.7), bands, tips, emblem]), 0, 1)
    # The old blue tips end at the new bands, so whiten what they leave.
    bare = blue * (x > 1.7) * (1 - red)
    new = new * (1 - bare[..., None]) + np.array([176, 178, 184.]) * bare[..., None]
    shade = np.where(blue > .5, 1, shade)
    new = new * (1 - tan[..., None]) + np.array([180, 182, 188.]) * tan[..., None]
    new = new * (1 - red[..., None]) + RED * shade[..., None] * red[..., None]
    drawn = ~np.isnan(z)
    return Image.fromarray(np.where(drawn[..., None], np.nan_to_num(new), old).clip(0, 255).astype(np.uint8))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    with open(sys.argv[1], 'rb') as f:
        archive = json.loads(zlib.decompress(f.read(), -15))
    ferret = archive[FERRET]
    paint = ferret['mats']['']
    image = Image.open(io.BytesIO(base64.b64decode(paint['albedo'].split(',')[1]))).convert('RGB')
    done = repaint(image, surface(ferret['parts'][0], image.width))
    data = io.BytesIO()
    done.save(data, 'WEBP', quality=88, method=6)
    paint['albedo'] = 'data:image/webp;base64,' + base64.b64encode(data.getvalue()).decode()
    pack = zlib.compressobj(9, zlib.DEFLATED, -15)
    body = pack.compress(json.dumps(archive, separators=(',', ':')).encode()) + pack.flush()
    with open(sys.argv[2], 'wb') as f:
        f.write(body)
    print('%d bytes written' % len(body))
