"""Synthetic keyboard input: type dictated text, mask a modifier release, bring a window forward.

Everything goes through SendInput. Our own keyboard hook ignores injected keys (LLKHF_INJECTED),
so nothing typed here can trigger a Cue shortcut.
"""

from __future__ import annotations

import ctypes
import sys
import time
from ctypes import wintypes

# An unassigned virtual key. Pressing it while Win or Alt is held makes Windows treat that
# press as a combination, so releasing Win doesn't open Start and releasing Alt doesn't focus
# the menu bar (the same trick AutoHotkey uses).
VK_MASK = 0xE8

VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN = 0x10, 0x11, 0x12, 0x5B, 0x5C
MODIFIERS = (VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN)

INPUT_KEYBOARD = 1
KEYEVENTF_KEYUP = 0x0002
KEYEVENTF_UNICODE = 0x0004

# Longest we wait for the user to let go of Ctrl / Win before typing (typing with Ctrl held would
# run shortcuts instead: Ctrl+A, Ctrl+S…).
MODIFIER_WAIT_S = 3.0
MAX_TEXT = 5000


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class _INPUTUNION(ctypes.Union):
    # MOUSEINPUT is the largest member: it sets the union's size, which SendInput checks.
    _fields_ = [("ki", KEYBDINPUT), ("mi", MOUSEINPUT)]


class INPUT(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("u", _INPUTUNION)]


def key_events(text: str) -> list[tuple[int, int, int]]:
    """Text → (vk, scan, flags) key events: one Unicode down/up per UTF-16 code unit. Pure."""
    text = " ".join(text.split())  # dictation is one line; no stray newlines or tabs
    data = text.encode("utf-16-le")
    events: list[tuple[int, int, int]] = []
    for i in range(0, len(data), 2):
        unit = data[i] | (data[i + 1] << 8)
        events.append((0, unit, KEYEVENTF_UNICODE))
        events.append((0, unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP))
    return events


def _send(events: list[tuple[int, int, int]]) -> int:
    if not events:
        return 0
    arr = (INPUT * len(events))()
    for i, (vk, scan, flags) in enumerate(events):
        arr[i].type = INPUT_KEYBOARD
        arr[i].u.ki = KEYBDINPUT(vk, scan, flags, 0, 0)
    return ctypes.windll.user32.SendInput(len(events), arr, ctypes.sizeof(INPUT))


def send_mask() -> None:
    """Press and release VK_MASK (see above)."""
    if sys.platform == "win32":
        _send([(VK_MASK, 0, 0), (VK_MASK, 0, KEYEVENTF_KEYUP)])


def modifiers_down() -> bool:
    state = ctypes.windll.user32.GetAsyncKeyState
    return any(state(vk) & 0x8000 for vk in MODIFIERS)


def type_text(text: str, wait_s: float = MODIFIER_WAIT_S) -> int:
    """Types `text` into whatever has keyboard focus, once no modifier is held.

    Returns the number of characters sent. Raises TimeoutError if a modifier stays down.
    """
    text = text[:MAX_TEXT]
    deadline = time.monotonic() + wait_s
    while modifiers_down():
        if time.monotonic() > deadline:
            raise TimeoutError("a modifier key is still held")
        time.sleep(0.01)
    events = key_events(text)
    sent = _send(events)
    return sent // 2


def foreground_window() -> int:
    """The window that has keyboard focus now (0 if none)."""
    return int(ctypes.windll.user32.GetForegroundWindow() or 0)


def focus_window(hwnd: int) -> bool:
    """Brings `hwnd` to the foreground and reports whether it got there.

    Windows only lets the process that sent the last input do that, so a masked key press goes
    first: a keyboard shortcut can then open Cue's text box. The foreground lock still refuses
    now and then (timing, an elevated app in front), so when it does, this thread joins the
    foreground window's input queue for a moment, which Windows always lets take the foreground.
    """
    user32 = ctypes.windll.user32
    target = wintypes.HWND(hwnd)
    send_mask()
    user32.ShowWindow(target, 5)  # SW_SHOW
    if user32.SetForegroundWindow(target) and user32.GetForegroundWindow() == hwnd:
        return True
    fg = user32.GetForegroundWindow()
    fg_thread = user32.GetWindowThreadProcessId(fg, None) if fg else 0
    own_thread = ctypes.windll.kernel32.GetCurrentThreadId()
    attached = bool(fg_thread and fg_thread != own_thread and user32.AttachThreadInput(own_thread, fg_thread, True))
    try:
        user32.BringWindowToTop(target)
        user32.SetForegroundWindow(target)
    finally:
        if attached:
            user32.AttachThreadInput(own_thread, fg_thread, False)
    return user32.GetForegroundWindow() == hwnd
