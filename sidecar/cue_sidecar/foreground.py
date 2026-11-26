"""Which window the user is asking about, and what to call its app.

The target is the topmost visible window under the pointer that doesn't belong to Cue
(`exclude_pids`), so typing into Cue's own window still asks about the app behind it.
"""

from __future__ import annotations

import ntpath
import sys
from dataclasses import dataclass

from .protocol import Rect

# exe (lower case, no extension) → name for the "Looking at …" chip and history.
FRIENDLY: dict[str, str] = {
    "excel": "Excel",
    "winword": "Word",
    "powerpnt": "PowerPoint",
    "outlook": "Outlook",
    "olk": "Outlook",
    "onenote": "OneNote",
    "msaccess": "Access",
    "mspub": "Publisher",
    "teams": "Teams",
    "ms-teams": "Teams",
    "msedge": "Edge",
    "chrome": "Chrome",
    "firefox": "Firefox",
    "brave": "Brave",
    "opera": "Opera",
    "code": "VS Code",
    "devenv": "Visual Studio",
    "explorer": "File Explorer",
    "notepad": "Notepad",
    "mspaint": "Paint",
    "systemsettings": "Settings",
    "taskmgr": "Task Manager",
    "cmd": "Command Prompt",
    "powershell": "PowerShell",
    "pwsh": "PowerShell",
    "windowsterminal": "Terminal",
    "slack": "Slack",
    "discord": "Discord",
    "spotify": "Spotify",
    "figma": "Figma",
    "photoshop": "Photoshop",
    "illustrator": "Illustrator",
    "acrobat": "Acrobat",
    "acrord32": "Acrobat Reader",
    "obs64": "OBS Studio",
    "vlc": "VLC",
    "steam": "Steam",
    "zoom": "Zoom",
    "blender": "Blender",
    "gimp-2.10": "GIMP",
}
# Hosts whose own name says nothing; the window title names the app instead.
TITLE_HOSTS = {"applicationframehost", "javaw", "java", "python", "pythonw", "electron"}
# Window classes that get a fixed name whatever their exe.
CLASS_NAMES = {"Progman": "Desktop", "WorkerW": "Desktop", "Shell_TrayWnd": "Taskbar", "Shell_SecondaryTrayWnd": "Taskbar"}


def app_windows(main: int, windows: list[tuple[int, Rect]], limit: int = 4) -> list[int]:
    """The main window plus the app's windows above it (an open menu, a dropdown, a dialog),
    topmost first. `windows` are one process's windows in Z order. Pure, so it's unit-tested."""
    above: list[int] = []
    for hwnd, _rect in windows:
        if hwnd == main:
            return [*above[: limit - 1], main]
        above.append(hwnd)
    return [main]  # main isn't among them (just closed?): look at it alone


@dataclass(frozen=True)
class Window:
    hwnd: int
    pid: int
    exe: str
    title: str
    class_name: str
    rect: Rect
    app_name: str


def friendly_name(exe_path: str, title: str = "", description: str = "", class_name: str = "") -> str:
    """Best short name for an app. Pure, so it's unit-tested."""
    if class_name in CLASS_NAMES:
        return CLASS_NAMES[class_name]
    stem = ntpath.splitext(ntpath.basename(exe_path))[0].lower() if exe_path else ""
    if stem in FRIENDLY:
        return FRIENDLY[stem]
    title = title.strip()
    if stem in TITLE_HOSTS and title:
        return _title_app(title)
    if description.strip():
        return description.strip()
    if title:
        return _title_app(title)
    return ntpath.splitext(ntpath.basename(exe_path))[0] if exe_path else "this app"


def _title_app(title: str) -> str:
    # "Book1 - Excel" / "Inbox – Outlook": the app is usually the last part.
    for sep in (" - ", " — ", " – ", " | "):
        if sep in title:
            return title.rsplit(sep, 1)[1].strip() or title
    return title


# --- Win32 --------------------------------------------------------------------------------------

if sys.platform == "win32":
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    dwmapi = ctypes.windll.dwmapi
    version = ctypes.windll.version

    WS_EX_TRANSPARENT = 0x20
    GWL_EXSTYLE = -20
    DWMWA_EXTENDED_FRAME_BOUNDS = 9
    DWMWA_CLOAKED = 14
    PROCESS_QUERY_LIMITED_INFORMATION = 0x1000

    user32.GetWindowLongW.restype = ctypes.c_long
    user32.GetForegroundWindow.restype = wintypes.HWND
    kernel32.OpenProcess.restype = wintypes.HANDLE

    _EnumWindowsProc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def _rect(hwnd: int) -> Rect | None:
        r = wintypes.RECT()
        ok = dwmapi.DwmGetWindowAttribute(
            wintypes.HWND(hwnd), DWMWA_EXTENDED_FRAME_BOUNDS, ctypes.byref(r), ctypes.sizeof(r)
        ) == 0
        if not ok and not user32.GetWindowRect(wintypes.HWND(hwnd), ctypes.byref(r)):
            return None
        if r.right <= r.left or r.bottom <= r.top:
            return None
        return Rect(x=r.left, y=r.top, width=r.right - r.left, height=r.bottom - r.top)

    WS_EX_LAYERED = 0x80000
    LWA_ALPHA = 0x2

    def _invisible_layered(hwnd: int, exstyle: int) -> bool:
        """Fully transparent layered windows (alpha 0): game and recording overlays such as
        NVIDIA's, which sit over the whole screen showing nothing."""
        if not exstyle & WS_EX_LAYERED:
            return False
        key, alpha, flags = wintypes.DWORD(), ctypes.c_ubyte(), wintypes.DWORD()
        if not user32.GetLayeredWindowAttributes(
            wintypes.HWND(hwnd), ctypes.byref(key), ctypes.byref(alpha), ctypes.byref(flags)
        ):
            return False  # per-pixel alpha (UpdateLayeredWindow): can't tell, keep it
        return bool(flags.value & LWA_ALPHA) and alpha.value == 0

    def _cloaked(hwnd: int) -> bool:
        value = wintypes.DWORD()
        hr = dwmapi.DwmGetWindowAttribute(
            wintypes.HWND(hwnd), DWMWA_CLOAKED, ctypes.byref(value), ctypes.sizeof(value)
        )
        return hr == 0 and value.value != 0

    def _pid(hwnd: int) -> int:
        pid = wintypes.DWORD()
        user32.GetWindowThreadProcessId(wintypes.HWND(hwnd), ctypes.byref(pid))
        return pid.value

    def _text(hwnd: int) -> str:
        n = user32.GetWindowTextLengthW(wintypes.HWND(hwnd))
        buf = ctypes.create_unicode_buffer(n + 1)
        user32.GetWindowTextW(wintypes.HWND(hwnd), buf, n + 1)
        return buf.value

    def _class(hwnd: int) -> str:
        buf = ctypes.create_unicode_buffer(256)
        user32.GetClassNameW(wintypes.HWND(hwnd), buf, 256)
        return buf.value

    def exe_path(pid: int) -> str:
        handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
        if not handle:
            return ""
        try:
            size = wintypes.DWORD(1024)
            buf = ctypes.create_unicode_buffer(size.value)
            if kernel32.QueryFullProcessImageNameW(handle, 0, buf, ctypes.byref(size)):
                return buf.value
            return ""
        finally:
            kernel32.CloseHandle(handle)

    def file_description(path: str) -> str:
        if not path:
            return ""
        size = version.GetFileVersionInfoSizeW(path, None)
        if not size:
            return ""
        data = ctypes.create_string_buffer(size)
        if not version.GetFileVersionInfoW(path, 0, size, data):
            return ""
        ptr, length = ctypes.c_void_p(), wintypes.UINT()
        if not version.VerQueryValueW(data, "\\VarFileInfo\\Translation", ctypes.byref(ptr), ctypes.byref(length)):
            return ""
        if length.value < 4:
            return ""
        lang, codepage = ctypes.cast(ptr, ctypes.POINTER(wintypes.WORD * 2)).contents
        key = f"\\StringFileInfo\\{lang:04x}{codepage:04x}\\FileDescription"
        if not version.VerQueryValueW(data, key, ctypes.byref(ptr), ctypes.byref(length)) or not length.value:
            return ""
        return ctypes.wstring_at(ptr, length.value - 1).strip()

    def _describe(hwnd: int, rect: Rect) -> Window:
        pid = _pid(hwnd)
        path = exe_path(pid)
        title = _text(hwnd)
        cls = _class(hwnd)
        return Window(
            hwnd=hwnd,
            pid=pid,
            exe=path,
            title=title,
            class_name=cls,
            rect=rect,
            app_name=friendly_name(path, title, file_description(path), cls),
        )

    def _candidates(exclude: set[int]) -> list[tuple[int, Rect]]:
        """Visible, uncloaked, not click-through, not Cue: in Z order, topmost first."""
        out: list[tuple[int, Rect]] = []

        def visit(hwnd, _):
            if not user32.IsWindowVisible(hwnd) or user32.IsIconic(hwnd):
                return True
            exstyle = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
            if exstyle & WS_EX_TRANSPARENT or _invisible_layered(hwnd, exstyle):
                return True
            if _cloaked(hwnd) or _pid(hwnd) in exclude:
                return True
            rect = _rect(hwnd)
            if rect is not None:
                out.append((hwnd, rect))
            return True

        user32.EnumWindows(_EnumWindowsProc(visit), 0)
        return out

    def window_at(x: int, y: int, exclude_pids: list[int] | None = None, within: Rect | None = None) -> Window | None:
        """Topmost eligible window under (x, y); else the foreground window; else the first one
        on `within` (the pointer's display)."""
        exclude = set(exclude_pids or ())
        exclude.add(kernel32.GetCurrentProcessId())
        found = _candidates(exclude)
        for hwnd, rect in found:
            if rect.contains(x, y):
                return _describe(hwnd, rect)
        fg = user32.GetForegroundWindow()
        for hwnd, rect in found:
            if hwnd == fg:
                return _describe(hwnd, rect)
        for hwnd, rect in found:
            if within is None or rect.intersect(within):
                return _describe(hwnd, rect)
        return None

    def windows_of(pid: int, exclude_pids: list[int] | None = None) -> list[tuple[int, Rect]]:
        """Every eligible top-level window of one process, topmost first."""
        exclude = set(exclude_pids or ())
        exclude.add(kernel32.GetCurrentProcessId())
        if pid in exclude:
            return []
        return [(h, r) for h, r in _candidates(exclude) if _pid(h) == pid]

    def describe(hwnd: int, rect: Rect) -> Window:
        return _describe(hwnd, rect)

    def stack(exclude_pids: list[int] | None = None) -> list[tuple[int, Rect, int, str]]:
        """Every visible window as (hwnd, rect, pid, class), topmost first, for working out what
        covers what. Unlike window_at, Cue's own windows are included (they cover the app)."""
        exclude = set(exclude_pids or ())
        exclude.add(kernel32.GetCurrentProcessId())
        return [(h, r, _pid(h), _class(h)) for h, r in _candidates(exclude)]

else:  # pragma: no cover - the sidecar only ships on Windows

    def window_at(x: int, y: int, exclude_pids: list[int] | None = None, within: Rect | None = None) -> Window | None:
        return None

    def windows_of(pid: int, exclude_pids: list[int] | None = None) -> list[tuple[int, Rect]]:
        return []

    def describe(hwnd: int, rect: Rect) -> Window:
        raise OSError("Windows only")

    def stack(exclude_pids: list[int] | None = None) -> list[tuple[int, Rect, int, str]]:
        return []
