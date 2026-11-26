import os
import sys

import pytest

from cue_sidecar.foreground import friendly_name


@pytest.mark.parametrize(
    ("exe", "title", "desc", "cls", "expected"),
    [
        (r"C:\Program Files\Microsoft Office\root\Office16\EXCEL.EXE", "Book1 - Excel", "Microsoft Excel", "XLMAIN", "Excel"),
        (r"C:\Windows\explorer.exe", "Downloads", "Windows Explorer", "CabinetWClass", "File Explorer"),
        (r"C:\Windows\explorer.exe", "", "Windows Explorer", "Shell_TrayWnd", "Taskbar"),
        (r"C:\Windows\explorer.exe", "Program Manager", "", "Progman", "Desktop"),
        (r"C:\Windows\System32\ApplicationFrameHost.exe", "Calculator", "Application Frame Host", "ApplicationFrameWindow", "Calculator"),
        (r"C:\Tools\inkscape.exe", "drawing.svg - Inkscape", "Inkscape", "gdkWindowToplevel", "Inkscape"),
        (r"C:\Tools\thing.exe", "Report – Thing Pro", "", "", "Thing Pro"),
        (r"C:\Tools\thing.exe", "", "", "", "thing"),
        ("", "", "", "", "this app"),
    ],
)
def test_friendly_name(exe, title, desc, cls, expected):
    assert friendly_name(exe, title, desc, cls) == expected


@pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
def test_window_at_skips_excluded_pids():
    from cue_sidecar.foreground import window_at

    win = window_at(10, 10)
    # Something always covers (10, 10): an app or, at worst, the desktop.
    assert win is not None and win.app_name
    again = window_at(10, 10, exclude_pids=[win.pid])
    assert again is None or again.pid != win.pid
    assert win.pid != os.getpid()


def test_app_windows_takes_popups_above_the_main_window():
    from cue_sidecar.foreground import app_windows
    from cue_sidecar.protocol import Rect

    r = Rect(x=0, y=0, width=10, height=10)
    menu, dialog, main, other = 4, 3, 2, 1
    assert app_windows(main, [(menu, r), (dialog, r), (main, r), (other, r)]) == [menu, dialog, main]
    assert app_windows(main, [(main, r), (other, r)]) == [main]
    assert app_windows(main, [(9, r), (8, r), (7, r), (6, r), (main, r)], limit=3) == [9, 8, main]
    assert app_windows(main, [(other, r)]) == [main]


@pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
def test_snapshot_prefers_the_guide_app_and_reports_capture():
    from cue_sidecar.protocol import Point, SnapshotParams
    from cue_sidecar.snapshot import Snapshotter

    win = window_at_center()
    captured = []
    snap = Snapshotter(on_captured=lambda: captured.append(True)).take(
        SnapshotParams(pointer=Point(x=0, y=0), prefer_pid=win.pid, hide_sensitive=False)
    )
    assert snap.pid == win.pid and captured == [True]


def window_at_center():
    from cue_sidecar.displays import list_displays
    from cue_sidecar.foreground import window_at

    d = list_displays()[0].bounds
    win = window_at(d.x + d.width // 2, d.y + d.height // 2)
    assert win is not None
    return win


@pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
def test_zoom_returns_a_full_resolution_close_up():
    import base64

    from cue_sidecar.protocol import Point, ZoomParams
    from cue_sidecar.snapshot import Snapshotter

    z = Snapshotter().zoom(ZoomParams(center=Point(x=200, y=200), size=300))
    assert z.region.width == 300 and z.image_size.width == 300 and z.scale == 1.0
    assert base64.b64decode(z.image_png).startswith(b"\x89PNG")
    edge = Snapshotter().zoom(ZoomParams(center=Point(x=5, y=5), size=300))
    assert edge.region.x == 0 and edge.region.width == 155  # clipped to the display
