"""Monitors in physical pixels. Needs the process to be per-monitor DPI aware (see __main__)."""

from __future__ import annotations

import sys

from .protocol import Display, Rect


def list_displays() -> list[Display]:
    """Every monitor, primary first, with bounds in physical px and scale = DPI / 96."""
    if sys.platform != "win32":
        raise OSError("displays are only available on Windows")
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    shcore = ctypes.windll.shcore

    class MONITORINFO(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD),
            ("rcMonitor", wintypes.RECT),
            ("rcWork", wintypes.RECT),
            ("dwFlags", wintypes.DWORD),
        ]

    MONITORINFOF_PRIMARY = 1
    found: list[Display] = []

    MonitorEnumProc = ctypes.WINFUNCTYPE(
        wintypes.BOOL, wintypes.HMONITOR, wintypes.HDC, ctypes.POINTER(wintypes.RECT), wintypes.LPARAM
    )

    def on_monitor(hmon, _hdc, _rect, _data):
        info = MONITORINFO()
        info.cbSize = ctypes.sizeof(MONITORINFO)
        if not user32.GetMonitorInfoW(hmon, ctypes.byref(info)):
            return True
        dpi_x, dpi_y = wintypes.UINT(), wintypes.UINT()
        try:
            shcore.GetDpiForMonitor(hmon, 0, ctypes.byref(dpi_x), ctypes.byref(dpi_y))  # MDT_EFFECTIVE_DPI
            scale = dpi_x.value / 96 if dpi_x.value else 1.0
        except OSError:
            scale = 1.0
        r = info.rcMonitor
        found.append(
            Display(
                id=0,
                bounds=Rect(x=r.left, y=r.top, width=r.right - r.left, height=r.bottom - r.top),
                scale=round(scale, 4),
                primary=bool(info.dwFlags & MONITORINFOF_PRIMARY),
            )
        )
        return True

    user32.EnumDisplayMonitors(None, None, MonitorEnumProc(on_monitor), 0)
    return number(found)


def number(displays: list[Display]) -> list[Display]:
    """Primary first, then left to right, top to bottom; ids 1..n in that order."""
    ordered = sorted(displays, key=lambda d: (not d.primary, d.bounds.x, d.bounds.y))
    return [d.model_copy(update={"id": i}) for i, d in enumerate(ordered, start=1)]


def display_at(displays: list[Display], x: int, y: int) -> Display:
    """The display containing (x, y), or the nearest one (the pointer can sit on an edge)."""
    if not displays:
        raise ValueError("no displays")
    for d in displays:
        if d.bounds.contains(x, y):
            return d
    return min(displays, key=lambda d: _distance_sq(d.bounds, x, y))


def _distance_sq(r: Rect, x: int, y: int) -> int:
    dx = max(r.x - x, 0, x - (r.x + r.width - 1))
    dy = max(r.y - y, 0, y - (r.y + r.height - 1))
    return dx * dx + dy * dy
