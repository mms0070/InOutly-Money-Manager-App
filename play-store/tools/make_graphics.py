"""Builds the Google Play graphics for InOutly.

    python play-store/tools/make_graphics.py <folder with raw screenshots>

Writes play-store/icon-512.png, play-store/feature-graphic.png and play-store/screenshots/*.png.
Raw screenshots are 1080x2400 PNGs from the Android emulator (adb exec-out screencap -p), taken
with SAMPLE data only, named home.png, book.png, add.png, reports.png, check.png and about.png.
Needs Pillow and numpy, and the npm packages installed (the fonts come from node_modules).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'play-store'
FONTS = ROOT / 'node_modules' / '@fontsource-variable'
SERIF = FONTS / 'playfair-display' / 'files' / 'playfair-display-latin-wght-normal.woff2'
SANS = FONTS / 'inter' / 'files' / 'inter-latin-wght-normal.woff2'

BG = (10, 10, 12)
GOLD = [(0.0, (243, 220, 160)), (0.5, (226, 194, 125)), (1.0, (184, 137, 58))]
TEXT_2 = (200, 194, 184)
TEXT_3 = (150, 144, 134)


def font(path, size, weight='Regular'):
    f = ImageFont.truetype(str(path), size)
    f.set_variation_by_name(weight)
    return f


def gradient(w, h, p0, p1, stops):
    """Linear gradient from point p0 to p1 (pixels) through colour stops."""
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    t = np.clip(((xs - p0[0]) * dx + (ys - p0[1]) * dy) / (dx * dx + dy * dy), 0, 1)
    out = np.zeros((h, w, 3), np.float32)
    for (o0, c0), (o1, c1) in zip(stops, stops[1:]):
        m = (t >= o0) & (t <= o1)
        k = ((t - o0) / max(o1 - o0, 1e-6))[..., None]
        out[m] = (np.array(c0) + (np.array(c1) - np.array(c0)) * k)[m]
    return Image.fromarray(out.astype(np.uint8), 'RGB')


def glow(w, h, cx, cy, radius, color, strength):
    """Soft radial glow, as on the app's balance card."""
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2) / radius
    a = np.clip(1 - d, 0, 1) ** 2 * strength
    base = np.array(BG, np.float32)
    out = base + (np.array(color, np.float32) - base) * a[..., None]
    return Image.fromarray(out.astype(np.uint8), 'RGB')


def arrows_mask(size, scale, offset):
    """The InOutly mark (from ic_launcher_foreground.xml) as an anti-aliased mask."""
    ss = 4
    m = Image.new('L', (size * ss, size * ss), 0)
    d = ImageDraw.Draw(m)
    w = 6.5 * scale * ss

    def p(x, y):
        return ((x - offset) * scale * ss, (y - offset) * scale * ss)

    for pts in ([(43, 33), (43, 73)], [(34, 64), (43, 73), (52, 64)], [(65, 75), (65, 35)], [(56, 44), (65, 35), (74, 44)]):
        xy = [p(*q) for q in pts]
        d.line(xy, fill=255, width=round(w))
        for x, y in xy:
            d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=255)
    return m.resize((size, size), Image.LANCZOS)


def mark(size, scale, offset):
    """Gold mark on a transparent square."""
    g = gradient(size, size, ((34 - offset) * scale, (33 - offset) * scale), ((74 - offset) * scale, (75 - offset) * scale), GOLD)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(g, (0, 0), arrows_mask(size, scale, offset))
    return out


def gold_text(img, xy, text, f, anchor='la'):
    d = ImageDraw.Draw(img)
    l, t, r, b = d.textbbox(xy, text, font=f, anchor=anchor)
    m = Image.new('L', img.size, 0)
    ImageDraw.Draw(m).text(xy, text, font=f, anchor=anchor, fill=255)
    g = gradient(img.size[0], img.size[1], (l, t), (r, b), GOLD)
    img.paste(g, (0, 0), m)


def spaced(d, xy, text, f, fill, spacing, anchor='l'):
    """Letter-spaced caps, like the app's small labels."""
    x, y = xy
    total = sum(d.textlength(c, font=f) for c in text) + spacing * (len(text) - 1)
    if anchor == 'm':
        x -= total / 2
    for c in text:
        d.text((x, y), c, font=f, fill=fill, anchor='ls')
        x += d.textlength(c, font=f) + spacing


def rounded(img, radius):
    ss = 4
    m = Image.new('L', (img.size[0] * ss, img.size[1] * ss), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, m.size[0] - 1, m.size[1] - 1), radius * ss, fill=255)
    out = img.convert('RGBA')
    out.putalpha(m.resize(img.size, Image.LANCZOS))
    return out


def clean_status_bar(shot):
    """Paint over the emulator's leftover alert icon next to the clock."""
    shot = shot.convert('RGB')
    ImageDraw.Draw(shot).rectangle((126, 4, 186, 60), fill=shot.getpixel((220, 30)))
    return shot


def icon():
    size = 512
    img = Image.new('RGBA', (size, size), BG + (255,))
    # The launcher shows the middle 72 of the 108-unit adaptive canvas; Play shows the full square.
    img.alpha_composite(mark(size, size / 72, 18))
    img.convert('RGB').save(OUT / 'icon-512.png')
    return img


def phone(shot, width):
    """Screenshot inside a slim dark bezel with rounded corners."""
    bezel = round(width * 0.018)
    sw = width - 2 * bezel
    sh = round(shot.size[1] * sw / shot.size[0])
    screen = rounded(shot.resize((sw, sh), Image.LANCZOS), round(sw * 0.075))
    body = rounded(Image.new('RGB', (width, sh + 2 * bezel), (34, 33, 37)), round(width * 0.085))
    hl = Image.new('L', body.size, 0)
    ImageDraw.Draw(hl).rounded_rectangle((0, 0, body.size[0] - 1, body.size[1] - 1), round(width * 0.085), outline=255, width=3)
    body.paste((88, 80, 64), (0, 0), hl)
    body.alpha_composite(screen, (bezel, bezel))
    return body


def drop_shadow(canvas, item, xy, blur=40, alpha=160):
    sh = Image.new('L', canvas.size, 0)
    sh.paste(item.getchannel('A').point(lambda a: alpha if a else 0), xy)
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    canvas.paste(Image.new('RGB', canvas.size, (0, 0, 0)), (0, 16), sh)
    canvas.paste(item, xy, item)


def feature_graphic(home_shot):
    w, h = 1024, 500
    img = glow(w, h, 820, 120, 620, (92, 74, 40), 0.55)
    # Icon tile.
    tile = Image.new('RGBA', (150, 150), (20, 20, 23, 255))
    tile.alpha_composite(mark(150, 150 / 72, 18))
    tile = rounded(tile, 36)
    ring = Image.new('L', tile.size, 0)
    ImageDraw.Draw(ring).rounded_rectangle((0, 0, 149, 149), 36, outline=255, width=2)
    tile.paste((70, 62, 46), (0, 0), ring)
    img.paste(tile, (64, 92), tile)
    gold_text(img, (60, 340), 'InOutly', font(SERIF, 112, 'SemiBold'), anchor='ls')
    d = ImageDraw.Draw(img)
    spaced(d, (66, 392), 'DAILY MONEY TRACKER', font(SANS, 21, 'Medium'), TEXT_3, 7)
    d.text((64, 440), 'Your cash book. Offline, private, no ads.', font=font(SANS, 26), fill=TEXT_2, anchor='ls')
    # Phone on the right, cut off by the bottom edge.
    ph = phone(clean_status_bar(home_shot), 330)
    ph = ph.rotate(-8, resample=Image.BICUBIC, expand=True)
    drop_shadow(img, ph, (640, 46), blur=30, alpha=190)
    img.save(OUT / 'feature-graphic.png')


SHOTS = [
    ('home', 'Every rupee, in and out', 'Your total balance and today’s money at a glance'),
    ('book', 'Balance after every entry', 'Like your hisaab notebook, and it always adds up'),
    ('add', 'Add an entry in seconds', 'Built-in calculator, quick dates and your accounts'),
    ('reports', 'See where your money goes', 'Monthly totals, trends and categories'),
    ('check', 'Match your bank statement', 'Balance Check shows where a difference started'),
    ('about', 'Private by design', 'Works offline. No ads, no tracking, no sign-up.'),
]


def wrap(d, text, f, max_w):
    words, lines, cur = text.split(), [], ''
    for wd in words:
        trial = f'{cur} {wd}'.strip()
        if d.textlength(trial, font=f) <= max_w:
            cur = trial
        else:
            lines.append(cur)
            cur = wd
    lines.append(cur)
    return lines


def screenshots(raw):
    (OUT / 'screenshots').mkdir(exist_ok=True)
    w, h = 1080, 1920
    head, sub = font(SERIF, 74, 'SemiBold'), font(SANS, 36)
    for i, (name, title, caption) in enumerate(SHOTS, 1):
        img = glow(w, h, w / 2, 120, 900, (80, 64, 34), 0.5)
        d = ImageDraw.Draw(img)
        y = 150
        for line in wrap(d, title, head, 960):
            gold_text(img, (w / 2, y), line, head, anchor='ms')
            y += 88
        d.text((w / 2, y + 2), caption, font=sub, fill=TEXT_2, anchor='ms')
        ph = phone(clean_status_bar(Image.open(Path(raw) / f'{name}.png')), 700)
        top = y + 56
        if top + ph.size[1] > h - 30:  # keep the whole phone on the canvas
            ph = phone(clean_status_bar(Image.open(Path(raw) / f'{name}.png')), round(700 * (h - 30 - top) / ph.size[1]))
        drop_shadow(img, ph, ((w - ph.size[0]) // 2, top))
        img.save(OUT / 'screenshots' / f'{i:02d}-{name}.png')


if __name__ == '__main__':
    raw = sys.argv[1]
    OUT.mkdir(exist_ok=True)
    icon()
    feature_graphic(Image.open(Path(raw) / 'home.png'))
    screenshots(raw)
    print('written to', OUT)
