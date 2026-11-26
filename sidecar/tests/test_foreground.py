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
