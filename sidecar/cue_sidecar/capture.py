"""Screenshots of one display, downscaled for the model.

`scale` is image px per physical px, so a point the model picks maps back with
physical = display.origin + point / scale (electron/geometry.cjs).
"""

from __future__ import annotations

import io
import threading

from PIL import Image

from .protocol import Rect

MAX_SIDE = 1568

_local = threading.local()


def _mss():
    # mss handles are per thread.
    sct = getattr(_local, "sct", None)
    if sct is None:
        import mss

        sct = _local.sct = mss.MSS() if hasattr(mss, "MSS") else mss.mss()
    return sct


def grab(bounds: Rect) -> Image.Image:
    """The area at native resolution (physical px), as RGB."""
    shot = _mss().grab({"left": bounds.x, "top": bounds.y, "width": bounds.width, "height": bounds.height})
    return Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")


def fit(size: tuple[int, int], max_side: int = MAX_SIDE) -> tuple[tuple[int, int], float]:
    """Target size with the longest side ≤ max_side, and the scale (never above 1)."""
    w, h = size
    scale = min(1.0, max_side / max(w, h))
    return (max(1, round(w * scale)), max(1, round(h * scale))), scale


def for_model(img: Image.Image, max_side: int = MAX_SIDE) -> tuple[Image.Image, float]:
    """Downscaled copy and its scale, measured on the rounded width so mapping back is exact."""
    original_width = img.size[0]
    (w, h), scale = fit(img.size, max_side)
    if scale < 1.0:
        img = img.resize((w, h), Image.Resampling.BILINEAR, reducing_gap=2.0)
    return img, w / original_width


def png_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG", compress_level=1)  # speed over size; it's ~1 MB either way
    return buf.getvalue()
