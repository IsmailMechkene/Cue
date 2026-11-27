"""Records the standard eval suite on this PC without the mouse: opens each app in a known
window position, takes the snapshot with the pointer at a chosen spot, and picks the expected
control by its UI Automation name.

Run with the SIDECAR's Python, and don't type or click while it runs (it opens windows and
sends a few keystrokes to them):

    sidecar\\.venv\\Scripts\\python server\\evals\\record_suite.py            # every case
    sidecar\\.venv\\Scripts\\python server\\evals\\record_suite.py --only vscode-spaces
    sidecar\\.venv\\Scripts\\python server\\evals\\record_suite.py --probe vscode   # list what UIA sees

Clean windows only: Explorer on C:\\Windows\\Media, VS Code and Notepad on sample files, Brave
on example.com in a throwaway profile. Nothing of your own tabs, code or files is captured.
Written for one 1920x1080 display at 100 %; positions are physical px.
"""

from __future__ import annotations

import argparse
import ctypes
import os
import shutil
import subprocess
import sys
import tempfile
import time
from collections.abc import Callable
from ctypes import wintypes
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from capture_case import CASES, record  # noqa: E402

user32 = ctypes.windll.user32
user32.GetForegroundWindow.restype = wintypes.HWND
# Without these, ctypes passes handles and HWND_TOPMOST wrongly and the calls fail (error 1400).
user32.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.UINT]
user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
user32.SetForegroundWindow.argtypes = [wintypes.HWND]
user32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
user32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
user32.IsWindow.argtypes = [wintypes.HWND]
user32.IsWindowVisible.argtypes = [wintypes.HWND]
user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
EnumProc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
HWND_TOPMOST, HWND_NOTOPMOST = -1, -2
SWP_SHOWWINDOW = 0x40
SW_RESTORE = 9
WM_CLOSE = 0x10
KEYEVENTF_KEYUP = 0x2
VK = {"alt": 0x12, "ctrl": 0x11, "shift": 0x10, "esc": 0x1B, "enter": 0x0D, "f": 0x46, "s": 0x53, "v": 0x56}

WORK = Path(tempfile.gettempdir()) / "cue-eval-suite"
BRAVE = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "BraveSoftware" / "Brave-Browser" / "Application" / "brave.exe"
CODE = Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Microsoft VS Code" / "Code.exe"
MEDIA = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Media"


# --- windows ------------------------------------------------------------------------------------


def _text(hwnd) -> str:
    n = user32.GetWindowTextLengthW(hwnd)
    buf = ctypes.create_unicode_buffer(n + 1)
    user32.GetWindowTextW(hwnd, buf, n + 1)
    return buf.value


def _class(hwnd) -> str:
    buf = ctypes.create_unicode_buffer(256)
    user32.GetClassNameW(hwnd, buf, 256)
    return buf.value


def windows() -> list[tuple[int, str, str]]:
    out = []

    def visit(h, _):
        if user32.IsWindowVisible(h):
            out.append((h, _class(h), _text(h)))
        return True

    user32.EnumWindows(EnumProc(visit), 0)
    return out


def existing() -> set[int]:
    """Windows open right now, so a launch only matches the window it opened."""
    return {h for h, _c, _t in windows()}


def wait_window(match: Callable[[str, str], bool], timeout: float = 15.0, exclude: set[int] = frozenset()) -> int:
    end = time.time() + timeout
    while time.time() < end:
        for h, cls, title in windows():
            if h not in exclude and match(cls, title):
                return h
        time.sleep(0.25)
    raise TimeoutError("window did not appear")


def place(hwnd: int, x: int, y: int, w: int, h: int) -> None:
    """Restores the window to (x, y, w, h) and puts it above every other normal window."""
    user32.ShowWindow(hwnd, SW_RESTORE)
    user32.SetWindowPos(hwnd, HWND_TOPMOST, x, y, w, h, SWP_SHOWWINDOW)
    user32.SetWindowPos(hwnd, HWND_NOTOPMOST, x, y, w, h, SWP_SHOWWINDOW)
    focus(hwnd)
    time.sleep(0.6)


def focus(hwnd: int) -> None:
    # Windows only lets the foreground app hand focus over; a tapped Alt counts as input.
    user32.keybd_event(VK["alt"], 0, 0, 0)
    user32.keybd_event(VK["alt"], 0, KEYEVENTF_KEYUP, 0)
    user32.SetForegroundWindow(hwnd)


def keys(*names: str) -> None:
    """Presses a chord, e.g. keys("ctrl", "shift", "s")."""
    for n in names:
        user32.keybd_event(VK[n], 0, 0, 0)
    for n in reversed(names):
        user32.keybd_event(VK[n], 0, KEYEVENTF_KEYUP, 0)
    time.sleep(0.8)


def close(hwnd: int) -> None:
    user32.PostMessageW(hwnd, WM_CLOSE, 0, 0)


# --- scenes -------------------------------------------------------------------------------------


@dataclass
class Scene:
    """Opened apps, keyed by name, closed together at the end."""

    hwnds: dict[str, int] = field(default_factory=dict)
    procs: list[subprocess.Popen] = field(default_factory=list)

    def close_all(self) -> None:
        for h in self.hwnds.values():
            close(h)
        end = time.time() + 8
        while time.time() < end and any(user32.IsWindow(h) and user32.IsWindowVisible(h) for h in self.hwnds.values()):
            time.sleep(0.2)
        time.sleep(0.5)
        for p in self.procs:
            if p.poll() is None:
                p.kill()


def sample_files() -> list[Path]:
    WORK.mkdir(parents=True, exist_ok=True)
    files = {
        "sample.py": "def greet(name):\n\tif name:\n\t\treturn f'Hello, {name}'\n\treturn 'Hello'\n\n\nprint(greet('world'))\n",
        "notes.md": "# Notes\n\nA sample file for Cue's evals.\n",
        "data.json": '{\n\t"items": [1, 2, 3]\n}\n',
    }
    for name, text in files.items():
        (WORK / name).write_text(text, encoding="utf-8")
    return [WORK / n for n in files]


def open_explorer(scene: Scene, rect=(80, 60, 1300, 800)) -> int:
    before = {h for h, _c, _t in windows()}
    subprocess.Popen(["explorer.exe", str(MEDIA)])
    h = wait_window(lambda c, t: c == "CabinetWClass" and t == "Media", exclude=before)
    scene.hwnds["explorer"] = h
    place(h, *rect)
    time.sleep(1.5)
    place(h, *rect)  # Explorer moves a new window back to where it last was; put it back
    return h


def open_notepad(scene: Scene, rect=(120, 80, 1100, 700), text: str | None = None) -> int:
    path = None
    if text is not None:
        WORK.mkdir(parents=True, exist_ok=True)
        path = WORK / "letter.txt"
        path.write_text(text, encoding="utf-8")
    before = existing()
    p = subprocess.Popen(["notepad.exe", *([str(path)] if path else [])])
    scene.procs.append(p)
    h = wait_window(lambda c, t: c == "Notepad" and ("letter" in t if path else "Untitled" in t), exclude=before)
    scene.hwnds["notepad"] = h
    place(h, *rect)
    time.sleep(1.0)
    place(h, *rect)  # like Explorer, Notepad reopens where it last was
    return h


def open_settings(scene: Scene, uri: str = "ms-settings:", rect=(100, 50, 1200, 850)) -> int:
    os.startfile(uri)  # noqa: S606
    h = wait_window(lambda c, t: c == "ApplicationFrameWindow" and t == "Settings")
    scene.hwnds["settings"] = h
    place(h, *rect)
    time.sleep(1.5)
    return h


def open_code(scene: Scene, rect=(60, 40, 1600, 950)) -> int:
    files = sample_files()
    before = existing()
    p = subprocess.Popen([str(CODE), "-n", "--disable-extensions", "--disable-workspace-trust", *map(str, files)])
    scene.procs.append(p)
    h = wait_window(lambda c, t: c == "Chrome_WidgetWin_1" and "Visual Studio Code" in t and any(f.name in t for f in files), timeout=30, exclude=before)
    scene.hwnds["code"] = h
    place(h, *rect)
    time.sleep(2.0)
    # The first file has the tabs; make it the active editor.
    subprocess.run([str(CODE), "-r", str(files[0])], check=False)
    time.sleep(1.5)
    return h


def open_brave(scene: Scene, rect=(80, 40, 1500, 950)) -> int:
    profile = WORK / "brave-profile"
    before = existing()
    p = subprocess.Popen([
        str(BRAVE), f"--user-data-dir={profile}", "--no-first-run", "--no-default-browser-check",
        "--disable-features=BraveRewards", "--new-window", "https://example.com",
    ])
    scene.procs.append(p)
    h = wait_window(lambda c, t: c == "Chrome_WidgetWin_1" and "Example Domain" in t, timeout=30, exclude=before)
    scene.hwnds["brave"] = h
    place(h, *rect)
    time.sleep(2.0)
    return h


def open_paint(scene: Scene, rect=(100, 60, 1300, 850)) -> int:
    before = existing()
    p = subprocess.Popen(["mspaint.exe"])
    scene.procs.append(p)
    h = wait_window(lambda c, t: c == "MSPaintApp", exclude=before)
    scene.hwnds["paint"] = h
    place(h, *rect)
    time.sleep(1.0)
    return h


# --- the suite ----------------------------------------------------------------------------------


El = tuple[str, str | None]  # (name pattern, role)


@dataclass
class Case:
    """One labelled question. The pointer is at a fraction of `app`'s window (`at`), or on the
    element `point_at` (questions like "what does this do?"). `expect` lists every right first
    click; `near` keeps only the match closest to that element (the active tab's close button)."""

    name: str
    question: str
    setup: Callable[[Scene], None]
    app: str
    at: tuple[float, float] = (0.6, 0.6)
    point_at: El | None = None
    expect: list[El] | None = None
    near: El | None = None
    # The answer is in another app's window than the one under the pointer (wrong-window cases).
    expect_in: str | None = None
    tags: list[str] = field(default_factory=list)


def explorer(scene: Scene) -> None:
    open_explorer(scene)


def code(scene: Scene) -> None:
    open_code(scene)


def brave(scene: Scene) -> None:
    open_brave(scene)


def settings_home(scene: Scene) -> None:
    open_settings(scene)


def settings_display(scene: Scene) -> None:
    open_settings(scene, "ms-settings:display")


def notepad(scene: Scene) -> None:
    open_notepad(scene, text="Dear Sam,\n\nThanks for the notes from Tuesday.\n")


def notepad_save_as(scene: Scene) -> None:
    h = open_notepad(scene)
    for _ in range(3):  # focus can be refused the first time; try a few times
        focus(h)
        time.sleep(0.5)
        if user32.GetForegroundWindow() == h:
            break
    keys("ctrl", "shift", "s")
    scene.hwnds["dialog"] = wait_window(lambda c, t: c == "#32770" and t == "Save As")
    time.sleep(1.0)


def notepad_under_explorer(scene: Scene) -> None:
    """Notepad on the left, Explorer on top of its right half."""
    open_notepad(scene, rect=(60, 60, 1000, 700), text="Dear Sam,\n\nThanks for the notes from Tuesday.\n")
    open_explorer(scene, rect=(600, 300, 1200, 650))


def paint(scene: Scene) -> None:
    open_paint(scene)


ADDRESS_OR_SEARCH = ("Search box, Find a setting", "Edit")  # typing the setting's name works too

SUITE: list[Case] = [
    # File Explorer (ribbon expanded on Home, Details view)
    Case("explorer-extensions", "How do I show file extensions?", explorer, "explorer", expect=[("View", "TabItem")], tags=["ribbon", "multi-step"]),
    Case("explorer-hidden", "How do I show hidden files?", explorer, "explorer", expect=[("View", "TabItem")], tags=["ribbon", "multi-step"]),
    Case("explorer-large-icons", "How do I switch to large icons?", explorer, "explorer", expect=[("Large Icons", "RadioButton")], tags=["tiny-icon", "status-bar"]),
    Case("explorer-new-folder", "How do I make a new folder here?", explorer, "explorer", expect=[("New folder", "Button")], tags=["duplicate-label"]),
    Case("explorer-sort-name", "How do I sort these files by name?", explorer, "explorer", expect=[("Name", "SplitButton")], tags=["header"]),
    Case("explorer-pointing", "What does this button do?", explorer, "explorer", point_at=(r"Up to .*", "Button"), expect=[(r"Up to .*", "Button")], tags=["pointing", "tiny-icon"]),
    Case("explorer-abstain", "How do I edit this sound's waveform here?", explorer, "explorer", tags=["cant-do"]),
    # VS Code (sample.py active, three tabs)
    Case("vscode-indent", "How do I switch this file to tabs instead of spaces?", code, "code", expect=[("Spaces: 4", "Button"), ("Spaces: 4", "Group")], tags=["status-bar"]),
    Case("vscode-wrap", "How do I turn on word wrap?", code, "code", expect=[("Application Menu", "MenuItem")], tags=["menu", "multi-step"]),
    Case("vscode-split", "How do I split the editor?", code, "code", expect=[(r"Split Editor Right.*", "Button")], tags=["tiny-icon"]),
    Case("vscode-close-tab", "How do I close this tab?", code, "code", expect=[(r"Close \(Ctrl\+F4\)", "Button")], near=("sample.py", "TabItem"), tags=["duplicate-label"]),
    Case("vscode-pointing", "What is this button?", code, "code", point_at=(r"Toggle Panel.*", "Button"), expect=[(r"Toggle Panel.*", "Button")], tags=["pointing", "tiny-icon"]),
    Case("vscode-abstain", "How do I print this file in color from here?", code, "code", tags=["cant-do"]),
    # Brave (fresh profile on example.com)
    Case("brave-bookmark", "How do I bookmark this page?", brave, "brave", expect=[("Bookmark this tab", "Button")], tags=["tiny-icon"]),
    Case("brave-cookies", "How do I clear cookies for just this site?", brave, "brave", expect=[("View site information", "Button")], tags=["tiny-icon", "multi-step"]),
    Case("brave-zoom", "How do I zoom in on the page?", brave, "brave", expect=[("Brave", "Button")], tags=["menu", "multi-step"]),
    Case("brave-new-tab", "How do I open a new tab?", brave, "brave", expect=[("New Tab", "Button")]),
    Case("brave-pointing", "What does this do?", brave, "brave", point_at=("Brave Shields", "Button"), expect=[("Brave Shields", "Button")], tags=["pointing"]),
    # Settings
    Case("settings-mic", "How do I stop apps from using my microphone?", settings_home, "settings", expect=[("Privacy", "ListItem"), ADDRESS_OR_SEARCH], tags=["multi-step"]),
    Case("settings-dark", "How do I turn on dark mode?", settings_home, "settings", expect=[("Personalization", "ListItem"), ADDRESS_OR_SEARCH], tags=["multi-step"]),
    Case("settings-night", "How do I turn on night light?", settings_display, "settings", expect=[("Night light", "Button")]),
    Case("settings-abstain", "How do I overclock my CPU here?", settings_home, "settings", tags=["cant-do"]),
    # Notepad
    Case("notepad-font", "How do I change the font?", notepad, "notepad", expect=[("Format", "MenuItem")], tags=["menu", "multi-step"]),
    Case("notepad-bigger", "How do I make the text bigger?", notepad, "notepad", expect=[("Format", "MenuItem"), ("View", "MenuItem")], tags=["menu", "multi-step"]),
    Case("notepad-table", "How do I insert a table?", notepad, "notepad", tags=["cant-do"]),
    Case("notepad-cancel", "How do I cancel this?", notepad_save_as, "dialog", expect=[("Cancel", "Button")], tags=["dialog"]),
    # Two windows
    Case("covered-close", "How do I close this window?", notepad_under_explorer, "notepad", at=(0.25, 0.5), expect=[("Close", "Button")], near=("Format", "MenuItem"), tags=["covered"]),
    Case("switch-notepad", "How do I change the font in Notepad?", notepad_under_explorer, "explorer", at=(0.6, 0.6), expect=[("Format", "MenuItem")], expect_in="notepad", tags=["wrong-window"]),
    # Paint (custom-drawn canvas, ribbon via UIA)
    Case("paint-resize", "How do I make the picture smaller?", paint, "paint", expect=[("Resize", "Button")]),
    Case("paint-circle", "How do I draw a circle?", paint, "paint", expect=[("Oval", "ListItem")], tags=["tiny-icon"]),
]


def window_rect(hwnd: int) -> tuple[int, int, int, int]:
    r = wintypes.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(r))
    return r.left, r.top, r.right - r.left, r.bottom - r.top


def guard(hwnd: int, at: tuple[int, int]) -> None:
    """Refuses to take a snapshot unless the window under `at` is the app this case opened, so
    a slow launch can never capture one of your own windows instead."""
    from capture_case import cue_pids
    from cue_sidecar import foreground

    want = wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(want))
    under = foreground.window_at(at[0], at[1], cue_pids())
    if under is None or under.pid != want.value:
        raise RuntimeError(f"pointer {at} is over {under.app_name if under else 'nothing'}, not the case's window")


def rects_of(options: list[El], at: tuple[int, int]) -> list[dict]:
    """Every element matching `options` in the window under `at`, right now."""
    from capture_case import cue_pids, find_expected
    from cue_sidecar.protocol import Point, SnapshotParams
    from cue_sidecar.snapshot import Snapshotter

    cap = Snapshotter().gather(SnapshotParams(pointer=Point(x=at[0], y=at[1]), exclude_pids=cue_pids()))
    return [rect for pattern, role in options for rect, _ in find_expected(cap.raw, pattern, role)]


def centre_of(pattern: str, role: str | None, at: tuple[int, int]) -> tuple[int, int]:
    """Where an element is on screen right now (for pointing questions and `near`)."""
    rect = rects_of([(pattern, role)], at)[0]
    return rect["x"] + rect["width"] // 2, rect["y"] + rect["height"] // 2


def run_case(case: Case, cases_dir: Path) -> None:
    from cue_sidecar.__main__ import set_dpi_awareness

    set_dpi_awareness()
    scene = Scene()
    try:
        case.setup(scene)
        x, y, w, h = window_rect(scene.hwnds[case.app])
        at = (int(x + w * case.at[0]), int(y + h * case.at[1]))
        guard(scene.hwnds[case.app], at)
        if case.point_at:
            at = centre_of(*case.point_at, at)
            guard(scene.hwnds[case.app], at)
        near = centre_of(*case.near, at) if case.near else None
        # The real pointer goes there too: it shows in screenshots, and that's how the model
        # sees what "this" is in a pointing question.
        user32.SetCursorPos(at[0], at[1])
        time.sleep(0.4)
        given = None
        if case.expect_in:
            ox, oy, ow, oh = window_rect(scene.hwnds[case.expect_in])
            given = rects_of(case.expect, (ox + ow // 4, oy + oh // 2))
        record(case.name, case.question, at=at, abstain=case.expect is None, expect=None if given else case.expect,
               expect_rect=given, near=near, tags=case.tags, cases_dir=cases_dir, overwrite=True)
    finally:
        keys("esc")
        scene.close_all()


def probe(app: str) -> None:
    from capture_case import cue_pids
    from cue_sidecar.__main__ import set_dpi_awareness

    set_dpi_awareness()
    from cue_sidecar.protocol import Point, SnapshotParams
    from cue_sidecar.snapshot import Snapshotter, build

    opener = {"explorer": open_explorer, "notepad": open_notepad, "settings": open_settings,
              "code": open_code, "brave": open_brave, "paint": open_paint,
              "display": lambda s: open_settings(s, "ms-settings:display")}[app]
    scene = Scene()
    try:
        h = opener(scene)
        r = wintypes.RECT()
        user32.GetWindowRect(h, ctypes.byref(r))
        at = ((r.left + r.right) // 2, (r.top + r.bottom) // 2)
        cap = Snapshotter().gather(SnapshotParams(pointer=Point(x=at[0], y=at[1]), exclude_pids=cue_pids()))
        snap, _ = build(cap)
        print(f"{cap.window.app_name if cap.window else '?'} at {at}: {len(cap.raw)} raw, {len(snap.elements)} listed")
        for e in snap.elements:
            print(f"  {e.id:5} {e.role:12} {e.name!r:60.60} {e.rect.x},{e.rect.y} {e.rect.width}x{e.rect.height}")
    finally:
        scene.close_all()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", action="append")
    ap.add_argument("--probe", help="list what UI Automation sees in one app, record nothing")
    ap.add_argument("--cases", default=str(CASES))
    args = ap.parse_args()
    if args.probe:
        probe(args.probe)
        return
    todo = [c for c in SUITE if not args.only or c.name in args.only]
    failed = []
    for case in todo:
        try:
            run_case(case, Path(args.cases))
        except Exception as exc:  # noqa: BLE001 - report and carry on with the next case
            print(f"[{case.name}] FAILED: {exc}")
            failed.append(case.name)
    print(f"\nrecorded {len(todo) - len(failed)}/{len(todo)}" + (f"; failed: {', '.join(failed)}" if failed else ""))
    shutil.rmtree(WORK / "brave-profile", ignore_errors=True)


if __name__ == "__main__":
    main()
