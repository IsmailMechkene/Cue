"""Only the app leaves the PC: everything else in the screenshot is greyed out.

A pixel is kept when the topmost window over it is one of the app's windows (its main window,
open menus, dialogs) or the taskbar. Other apps, the desktop and Cue's own windows become grey.
Where another window (Cue's chat, a chat app) covers the app's main window, the app's own
rendering (PrintWindow) fills the gap, so the model sees the whole app and nothing else.

`visible_mask` and `compose` are pure (unit-tested); the Win32 calls live in foreground.py and
capture.py.
"""

from __future__ import annotations

from PIL import Image, ImageDraw

from .protocol import Rect

FILL = (48, 48, 48)
TASKBAR_CLASSES = {"Shell_TrayWnd", "Shell_SecondaryTrayWnd"}
# Windows draws drop shadows outside a window's frame; covering windows are widened by this
# much so their shadows don't stay visible over the app.
SHADOW = 12


def _grow(r: Rect, by: int) -> Rect:
    return Rect(x=r.x - by, y=r.y - by, width=r.width + 2 * by, height=r.height + 2 * by)


def _local(r: Rect, origin: Rect) -> tuple[int, int, int, int]:
    return (r.x - origin.x, r.y - origin.y, r.x - origin.x + r.width - 1, r.y - origin.y + r.height - 1)


def visible_mask(area: Rect, layers: list[tuple[Rect, bool]]) -> Image.Image:
    """`layers` are windows bottom to top, each (rect, keep). Returns an 'L' mask of `area`:
    255 where the topmost window is a kept one, 0 elsewhere (painter's algorithm)."""
    mask = Image.new("L", (area.width, area.height), 0)
    draw = ImageDraw.Draw(mask)
    for rect, keep in layers:
        if rect.intersect(area) is None:
            continue
        draw.rectangle(_local(rect, area), fill=255 if keep else 0)
    return mask


def compose(
    screen: Image.Image,
    area: Rect,
    mask: Image.Image,
    patch: tuple[Image.Image, Rect, Rect] | None = None,
) -> Image.Image:
    """Grey canvas; the app's own rendering where its main window is covered (`patch` =
    (image, rect the image covers, visible part of the window)); the screen where it's kept."""
    out = Image.new("RGB", screen.size, FILL)
    if patch is not None:
        img, img_rect, visible = patch
        inside = visible.intersect(area)
        if inside is not None:
            # Crop the patch to the window's visible frame (PrintWindow also draws the invisible
            # resize borders), then place it in display coordinates.
            left, top = inside.x - img_rect.x, inside.y - img_rect.y
            piece = img.crop((left, top, left + inside.width, top + inside.height))
            out.paste(piece, (inside.x - area.x, inside.y - area.y))
    out.paste(screen.convert("RGB"), (0, 0), mask)
    return out


def layers_for(
    stack: list[tuple[int, Rect, int, str]],
    keep_hwnds: set[int],
) -> list[tuple[Rect, bool]]:
    """`stack` = (hwnd, rect, pid, class) topmost first → layers bottom to top. The taskbar is
    always kept: "switch back to it" and "open File Explorer" need it."""
    layers = []
    for hwnd, rect, _pid, cls in reversed(stack):
        keep = hwnd in keep_hwnds or cls in TASKBAR_CLASSES
        layers.append((rect if keep else _grow(rect, SHADOW), keep))
    return layers


def covered(mask: Image.Image, area: Rect, window: Rect) -> bool:
    """True when part of `window` isn't kept, i.e. something else is on top of it."""
    inside = window.intersect(area)
    if inside is None:
        return False
    box = _local(inside, area)
    region = mask.crop((box[0], box[1], box[2] + 1, box[3] + 1))
    return region.getextrema()[0] == 0
