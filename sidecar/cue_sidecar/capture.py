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


def print_window(hwnd: int) -> tuple[Image.Image, Rect] | None:
    """The window as it draws itself, even where other windows cover it (PrintWindow with
    PW_RENDERFULLCONTENT). Returns the image and the window rect it covers, or None if the app
    can't do it (some games and video players return black)."""
    import ctypes
    from ctypes import wintypes

    user32, gdi32 = ctypes.windll.user32, ctypes.windll.gdi32
    r = wintypes.RECT()
    if not user32.GetWindowRect(wintypes.HWND(hwnd), ctypes.byref(r)):
        return None
    w, h = r.right - r.left, r.bottom - r.top
    if w <= 0 or h <= 0 or w * h > 40_000_000:
        return None

    class BITMAPINFOHEADER(ctypes.Structure):
        _fields_ = [
            ("biSize", wintypes.DWORD), ("biWidth", wintypes.LONG), ("biHeight", wintypes.LONG),
            ("biPlanes", wintypes.WORD), ("biBitCount", wintypes.WORD), ("biCompression", wintypes.DWORD),
            ("biSizeImage", wintypes.DWORD), ("biXPelsPerMeter", wintypes.LONG), ("biYPelsPerMeter", wintypes.LONG),
            ("biClrUsed", wintypes.DWORD), ("biClrImportant", wintypes.DWORD),
        ]

    # Handles are 64-bit: without these, ctypes truncates them to int and the calls fail.
    user32.GetWindowDC.argtypes = [wintypes.HWND]
    user32.GetWindowDC.restype = wintypes.HDC
    user32.ReleaseDC.argtypes = [wintypes.HWND, wintypes.HDC]
    user32.PrintWindow.argtypes = [wintypes.HWND, wintypes.HDC, wintypes.UINT]
    user32.PrintWindow.restype = wintypes.BOOL
    gdi32.CreateCompatibleDC.argtypes = [wintypes.HDC]
    gdi32.CreateCompatibleDC.restype = wintypes.HDC
    gdi32.CreateCompatibleBitmap.argtypes = [wintypes.HDC, ctypes.c_int, ctypes.c_int]
    gdi32.CreateCompatibleBitmap.restype = wintypes.HBITMAP
    gdi32.SelectObject.argtypes = [wintypes.HDC, wintypes.HGDIOBJ]
    gdi32.SelectObject.restype = wintypes.HGDIOBJ
    gdi32.GetDIBits.argtypes = [
        wintypes.HDC, wintypes.HBITMAP, wintypes.UINT, wintypes.UINT, ctypes.c_void_p, ctypes.c_void_p, wintypes.UINT
    ]
    gdi32.DeleteObject.argtypes = [wintypes.HGDIOBJ]
    gdi32.DeleteDC.argtypes = [wintypes.HDC]
    win_dc = user32.GetWindowDC(hwnd)
    mem_dc = gdi32.CreateCompatibleDC(win_dc)
    bmp = gdi32.CreateCompatibleBitmap(win_dc, w, h)
    old = gdi32.SelectObject(mem_dc, bmp)
    try:
        if not user32.PrintWindow(hwnd, mem_dc, 2):  # PW_RENDERFULLCONTENT
            return None
        info = BITMAPINFOHEADER(ctypes.sizeof(BITMAPINFOHEADER), w, -h, 1, 32, 0, 0, 0, 0, 0, 0)
        buf = ctypes.create_string_buffer(w * h * 4)
        if not gdi32.GetDIBits(mem_dc, bmp, 0, h, buf, ctypes.byref(info), 0):
            return None
        img = Image.frombuffer("RGB", (w, h), buf, "raw", "BGRX", 0, 1)
    finally:
        gdi32.SelectObject(mem_dc, old)
        gdi32.DeleteObject(bmp)
        gdi32.DeleteDC(mem_dc)
        user32.ReleaseDC(hwnd, win_dc)
    # All black means the app didn't draw for us.
    if max(img.convert("L").resize((32, 32)).getextrema()) < 8:
        return None
    return img, Rect(x=r.left, y=r.top, width=w, height=h)


def png_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG", compress_level=1)  # speed over size; it's ~1 MB either way
    return buf.getvalue()
