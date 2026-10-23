"""Generates the app and tray icons in assets/icons from the Cue logo geometry.

Logo = accent rounded square + white Cue triangle (same as src/components/icons/CueLogo.tsx).
Run with: python scripts/generate-icons.py   (needs Pillow)
"""
from pathlib import Path
from PIL import Image, ImageDraw

ACCENT = (214, 36, 90, 255)
WHITE = (255, 255, 255, 255)
# TRIANGLE_PATH in a 24-unit box, placed like CueLogo: translate(12 12) scale(1.75) inside 64 units.
TRIANGLE = [(5, 3.5), (20, 10.2), (12.6, 12.6), (10.2, 20)]
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'icons'
SS = 16  # supersampling factor


def logo(size: int, radius_units: float = 15) -> Image.Image:
    big = size * SS
    unit = big / 64
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, big - 1, big - 1], radius=radius_units * unit, fill=ACCENT)
    pts = [((x * 1.75 + 12) * unit, (y * 1.75 + 12) * unit) for x, y in TRIANGLE]
    d.polygon(pts, fill=WHITE)
    # Round the triangle's corners like the SVG's round stroke join.
    stroke = 1.6 * 1.75 * unit
    d.line(pts + [pts[0]], fill=WHITE, width=round(stroke), joint='curve')
    for x, y in pts:
        r = stroke / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=WHITE)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    logo(512).save(OUT / 'icon.png')
    logo(256).save(OUT / 'icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    # Tray: Windows picks tray.png at 100% and the @1.5x / @2x files on high-DPI screens.
    logo(16, 3.5 * 4).save(OUT / 'tray.png')
    logo(24, 3.5 * 4).save(OUT / 'tray@1.5x.png')
    logo(32, 3.5 * 4).save(OUT / 'tray@2x.png')
    print('icons written to', OUT)


if __name__ == '__main__':
    main()
