"""Generates the Cue logo masters (assets/logo/*.svg) and the app and tray icons (assets/icons) from one geometry.

The mark: a thick "C" ring, open to the lower right, with the Cue pointer entering through the opening and aiming
at the centre. All coordinates are in a 256-unit symbol box. CueLogo.tsx draws LOGO_PATHS / LOGO_SMALL_PATHS from
src/constants/brand.ts; after changing the geometry here, run the script and paste the printed lines there.
Run with: python scripts/generate-icons.py   (needs Pillow)
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

ACCENT_HEX = '#D6245A'
ACCENT = (214, 36, 90, 255)
WHITE = (255, 255, 255, 255)
ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / 'assets' / 'icons'
LOGO = ROOT / 'assets' / 'logo'
SS = 16  # supersampling factor for the PNGs

# Regular cut, for 32 px and up.
REGULAR = dict(c=(128, 127), R=100, r=60, gap=37, tip=(120, 119), size=0.8, round_ring=6, round_tip=12, round_notch=8)
# Small cut, for 16-24 px (tray): thicker ring, wider opening, larger pointer.
SMALL = dict(c=(116, 114), R=112, r=58, gap=52, tip=(128, 126), size=0.92, round_ring=4, round_tip=10, round_notch=6)
REGULAR_SCALE, SMALL_SCALE = 0.68, 0.84  # share of the app-icon tile the mark fills


# --- geometry ---------------------------------------------------------------------------------------------------

def polar(c, rad, deg):
    a = math.radians(deg)
    return (c[0] + rad * math.cos(a), c[1] + rad * math.sin(a))


def ring_path(c, R, r, gap, rho):
    """C ring open around 45° (lower right), solid the long way round, with filleted ends. Returns path segments."""
    a_end, a_start = 45 - gap, 45 + gap  # solid arc runs clockwise from a_start round to a_end (+360)
    do = math.degrees(math.asin(rho / (R - rho)))
    di = math.degrees(math.asin(rho / (r + rho)))
    lo = (R - rho) * math.cos(math.radians(do))
    li = (r + rho) * math.cos(math.radians(di))
    return [
        ('M', polar(c, li, a_start)),
        ('L', polar(c, lo, a_start)),
        ('A', rho, 0, 1, polar(c, R, a_start + do)),           # fillet: line -> outer circle
        ('A', R, 1, 1, polar(c, R, a_end + 360 - do)),          # outer arc the long way
        ('A', rho, 0, 1, polar(c, lo, a_end)),                 # fillet: outer circle -> line
        ('L', polar(c, li, a_end)),
        ('A', rho, 0, 1, polar(c, r, a_end - di + 360)),        # fillet: line -> inner circle
        ('A', r, 1, 0, polar(c, r, a_start + di)),             # inner arc back
        ('A', rho, 0, 1, polar(c, li, a_start)),               # fillet: inner circle -> line
        ('Z',),
    ]


def pointer_path(tip, size, rho_tip, rho_notch):
    """The Cue pointer (tip at upper left, notch at the tail) with rounded corners."""
    tx, ty = tip
    s = size
    pts = [(tx, ty), (tx + 150 * s, ty + 56 * s), (tx + 86 * s, ty + 86 * s), (tx + 56 * s, ty + 150 * s)]
    radii = [rho_tip, rho_tip, rho_notch, rho_tip]
    segs = []
    n = len(pts)
    for i, (v, rho) in enumerate(zip(pts, radii)):
        p, q = pts[i - 1], pts[(i + 1) % n]
        u1 = _unit(v, p)
        u2 = _unit(v, q)
        phi = math.acos(max(-1, min(1, u1[0] * u2[0] + u1[1] * u2[1])))
        t = rho / math.tan(phi / 2)
        a = (v[0] + u1[0] * t, v[1] + u1[1] * t)
        b = (v[0] + u2[0] * t, v[1] + u2[1] * t)
        cross = (v[0] - p[0]) * (q[1] - v[1]) - (v[1] - p[1]) * (q[0] - v[0])
        segs.append(('M' if i == 0 else 'L', a))
        segs.append(('A', rho, 0, 1 if cross > 0 else 0, b))
    segs.append(('Z',))
    return segs


def _unit(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = math.hypot(dx, dy)
    return (dx / d, dy / d)


def mark(cut):
    return [ring_path(cut['c'], cut['R'], cut['r'], cut['gap'], cut['round_ring']),
            pointer_path(cut['tip'], cut['size'], cut['round_tip'], cut['round_notch'])]


# --- output: SVG ------------------------------------------------------------------------------------------------

def _n(v):
    return f'{v:.2f}'.rstrip('0').rstrip('.')


def to_d(segs, scale=1.0, dx=0.0, dy=0.0):
    out = []
    pt = lambda p: f'{_n(p[0] * scale + dx)} {_n(p[1] * scale + dy)}'
    for s in segs:
        if s[0] in 'ML':
            out.append(f'{s[0]}{pt(s[1])}')
        elif s[0] == 'A':
            out.append(f'A{_n(s[1] * scale)} {_n(s[1] * scale)} 0 {s[2]} {s[3]} {pt(s[4])}')
        else:
            out.append('Z')
    return ''.join(out)


def svg(body, w=256, h=256):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'
            f'<title>Cue</title>{body}</svg>\n')


def symbol_svg(cut, fill):
    return svg(''.join(f'<path fill="{fill}" d="{to_d(p)}"/>' for p in mark(cut)))


def tile_svg(cut, scale=REGULAR_SCALE):
    """App icon: white mark on an accent rounded square (256 box, radius 60 = 15/64)."""
    off = 128 - 128 * scale
    paths = ''.join(f'<path fill="#FFFFFF" d="{to_d(p, scale, off, off)}"/>' for p in mark(cut))
    return svg(f'<rect width="256" height="256" rx="60" fill="{ACCENT_HEX}"/>{paths}')


# --- output: PNG ------------------------------------------------------------------------------------------------

def sample(segs, k):
    """Flatten a path (lines + circular arcs) to a polygon, scaled by k."""
    pts, cur = [], None
    for s in segs:
        if s[0] in 'ML':
            cur = s[1]
            pts.append(cur)
        elif s[0] == 'A':
            pts.extend(_arc_points(cur, s[4], s[1], s[2], s[3]))
            cur = s[4]
    return [(x * k, y * k) for x, y in pts]


def _arc_points(p0, p1, r, large, sweep, steps=48):
    # SVG endpoint arc -> centre parameterisation (circle only).
    mx, my = (p0[0] - p1[0]) / 2, (p0[1] - p1[1]) / 2
    d2 = mx * mx + my * my
    f = math.sqrt(max(0, r * r / d2 - 1))
    if large != sweep:
        f = -f
    cx = (p0[0] + p1[0]) / 2 + f * -my
    cy = (p0[1] + p1[1]) / 2 + f * mx
    a0 = math.atan2(p0[1] - cy, p0[0] - cx)
    a1 = math.atan2(p1[1] - cy, p1[0] - cx)
    da = a1 - a0
    if sweep and da < 0:
        da += 2 * math.pi
    if not sweep and da > 0:
        da -= 2 * math.pi
    return [(cx + r * math.cos(a0 + da * i / steps), cy + r * math.sin(a0 + da * i / steps)) for i in range(1, steps + 1)]


def icon_png(size, cut, scale=REGULAR_SCALE, radius=60):
    big = size * SS
    k = big / 256
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, big - 1, big - 1], radius=radius * k, fill=ACCENT)
    off = 128 - 128 * scale
    for p in mark(cut):
        d.polygon([(x + off * k, y + off * k) for x, y in sample(p, k * scale)], fill=WHITE)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    LOGO.mkdir(parents=True, exist_ok=True)
    ICONS.mkdir(parents=True, exist_ok=True)
    for name, fill in (('cue-symbol', ACCENT_HEX), ('cue-symbol-black', '#000000'), ('cue-symbol-white', '#FFFFFF')):
        (LOGO / f'{name}.svg').write_text(symbol_svg(REGULAR, fill))
    (LOGO / 'cue-symbol-small.svg').write_text(symbol_svg(SMALL, ACCENT_HEX))
    (LOGO / 'cue-app-icon.svg').write_text(tile_svg(REGULAR))
    (LOGO / 'cue-app-icon-small.svg').write_text(tile_svg(SMALL, SMALL_SCALE))

    icon_png(512, REGULAR).save(ICONS / 'icon.png')
    # Windows .ico: 16 and 24 px use the small cut so the pointer stays apart from the ring.
    frames = [icon_png(s, SMALL, SMALL_SCALE) if s <= 24 else icon_png(s, REGULAR) for s in (16, 24, 32, 48, 64, 128)]
    icon_png(256, REGULAR).save(ICONS / 'icon.ico', sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)],
                                append_images=frames)
    # Tray: Windows picks tray.png at 100% and the @1.5x / @2x files on high-DPI screens.
    icon_png(16, SMALL, SMALL_SCALE, 56).save(ICONS / 'tray.png')
    icon_png(24, SMALL, SMALL_SCALE, 56).save(ICONS / 'tray@1.5x.png')
    icon_png(32, SMALL, SMALL_SCALE, 56).save(ICONS / 'tray@2x.png')

    print('icons written to', ICONS, 'and', LOGO)
    for name, cut in (('LOGO_PATHS', REGULAR), ('LOGO_SMALL_PATHS', SMALL)):
        ring, pointer = mark(cut)
        print(f"export const {name} = {{ ring: '{to_d(ring)}', pointer: '{to_d(pointer)}' }};")


if __name__ == '__main__':
    main()
