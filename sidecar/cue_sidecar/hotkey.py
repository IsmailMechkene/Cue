"""The talk key: a low-level keyboard hook that watches one key and emits talk_down / talk_up.

`TalkKey` is the pure state machine (unit-tested). `HotkeyListener` feeds it from a pynput
hook thread. Low-level hooks see left and right modifiers as separate virtual keys, which is
why Right Ctrl alone can be the talk key (Electron's globalShortcut can't do that).
"""

from __future__ import annotations

import logging
import os
import threading
import time
from typing import Callable

log = logging.getLogger(__name__)

VK_BY_KEY: dict[str, int] = {
    "RightCtrl": 0xA3,  # VK_RCONTROL
    "RightAlt": 0xA5,  # VK_RMENU (AltGr on many layouts)
    "CapsLock": 0x14,  # VK_CAPITAL
    "F8": 0x77,  # VK_F8
}
# Keys whose normal effect we swallow while they are the talk key. Right Ctrl and Right Alt
# keep working as modifiers; Caps Lock would otherwise toggle every time you talk.
SUPPRESSED = {"CapsLock"}

# In hold mode, another key pressed this soon after the talk key means a shortcut (Right
# Ctrl + C), not talking. We end the press at once; Electron drops presses under 250 ms.
CHORD_WINDOW_S = 0.25

WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP = 0x100, 0x101, 0x104, 0x105
LLKHF_INJECTED = 0x10
# Dev and test runs only: let synthetic keys (SendInput) count, so the app can be driven by a script.
ALLOW_INJECTED = os.environ.get("CUE_SIDECAR_ALLOW_INJECTED") == "1"
# While a guide runs, at most one "a key was pressed" event per this many seconds.
ACTIVITY_EVERY_S = 0.5


class TalkKey:
    """Turns raw key downs and ups into talk_down / talk_up. Not thread-safe on its own."""

    def __init__(self, key: str = "RightCtrl", mode: str = "hold") -> None:
        self.key = key
        self.mode = mode
        self.paused = False
        self._reset()

    def _reset(self) -> None:
        self.held = False  # talk key physically down (to ignore auto-repeat)
        self.talking = False  # we sent talk_down without a matching talk_up
        self.pressed_at = 0.0

    @property
    def vk(self) -> int:
        return VK_BY_KEY[self.key]

    def set_key(self, key: str, mode: str) -> None:
        if key not in VK_BY_KEY:
            raise ValueError(f"unknown talk key {key!r}")
        if (key, mode) != (self.key, self.mode):
            self.key, self.mode = key, mode
            self._reset()

    def set_paused(self, paused: bool) -> None:
        self.paused = paused
        self._reset()  # nothing is sent while paused, and no half-press survives it

    def feed(self, vk: int, down: bool, now: float | None = None) -> str | None:
        """Returns "talk_down", "talk_up" or None for one key event."""
        if self.paused:
            return None
        now = time.monotonic() if now is None else now

        if vk != self.vk:
            if (
                down
                and self.mode == "hold"
                and self.held
                and self.talking
                and now - self.pressed_at < CHORD_WINDOW_S
            ):
                self.talking = False
                return "talk_up"
            return None

        if down:
            if self.held:
                return None  # auto-repeat
            self.held = True
            self.pressed_at = now
            if self.mode == "hold":
                self.talking = True
                return "talk_down"
            self.talking = not self.talking
            return "talk_down" if self.talking else "talk_up"

        if not self.held:
            return None
        self.held = False
        if self.mode == "hold" and self.talking:
            self.talking = False
            return "talk_up"
        return None

    def suppresses(self, vk: int) -> bool:
        return not self.paused and vk == self.vk and self.key in SUPPRESSED


class HotkeyListener:
    """Runs the keyboard hook in its own thread and calls `emit(event_name)`."""

    def __init__(self, emit: Callable[[str], None]) -> None:
        self._emit = emit
        self._machine = TalkKey()
        self._lock = threading.Lock()
        self._listener = None
        self._activity = False
        self._last_activity = 0.0

    def set_activity(self, enabled: bool) -> None:
        """Guides: emit `key` (no key identity) when any other key goes down."""
        self._activity = enabled

    def start(self) -> None:
        from pynput import keyboard

        self._listener = keyboard.Listener(win32_event_filter=self._filter)
        self._listener.daemon = True
        self._listener.start()
        log.info("keyboard hook on (%s, %s)", self._machine.key, self._machine.mode)

    def stop(self) -> None:
        if self._listener is not None:
            self._listener.stop()
            self._listener = None

    def set_key(self, key: str, mode: str) -> None:
        with self._lock:
            self._machine.set_key(key, mode)
        log.info("talk key %s, %s", key, mode)

    def set_paused(self, paused: bool) -> None:
        with self._lock:
            self._machine.set_paused(paused)
        log.info("paused" if paused else "resumed")

    def _filter(self, msg: int, data) -> bool:
        # Runs on the hook thread for every key on the system: keep it short.
        if data.flags & LLKHF_INJECTED and not ALLOW_INJECTED:
            return False
        if msg in (WM_KEYDOWN, WM_SYSKEYDOWN):
            down = True
        elif msg in (WM_KEYUP, WM_SYSKEYUP):
            down = False
        else:
            return False
        with self._lock:
            name = self._machine.feed(data.vkCode, down)
            suppress = self._machine.suppresses(data.vkCode)
        if name:
            self._emit(name)
        elif down and self._activity and data.vkCode != self._machine.vk:
            now = time.monotonic()
            if now - self._last_activity >= ACTIVITY_EVERY_S:
                self._last_activity = now
                self._emit("key")
        if suppress and self._listener is not None:
            self._listener.suppress_event()  # raises; pynput swallows the key system-wide
        return False  # we never need pynput's on_press / on_release callbacks
