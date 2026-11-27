"""Cue's keyboard shortcuts, from one low-level keyboard hook.

- Talk: hold Ctrl + Alt (default), or one key (Right Ctrl, Right Alt, Caps Lock, F8), hold or tap
  → talk_down / talk_up, and talk_cancel when the press turns out to be another shortcut.
- Dictate: hold Ctrl + Win → dictate_down / dictate_up / dictate_cancel. Electron types what
  you said where the text cursor is (sendkeys.type_text).
- Prompt: press Ctrl twice → prompt (Electron opens the island's Ask box).

`TalkKey`, `Chord` and `DoubleTap` are pure state machines (unit-tested). `HotkeyListener`
feeds them from a pynput hook thread. Low-level hooks see left and right modifiers as separate
virtual keys, which is why Right Ctrl alone can be the talk key (Electron's globalShortcut can't
do that, nor see a key being held).
"""

from __future__ import annotations

import logging
import os
import threading
import time
from typing import Callable

from . import sendkeys

log = logging.getLogger(__name__)

CTRL = frozenset({0x11, 0xA2, 0xA3})  # VK_CONTROL, VK_LCONTROL, VK_RCONTROL
ALT = frozenset({0x12, 0xA4, 0xA5})  # VK_MENU, VK_LMENU, VK_RMENU
WIN = frozenset({0x5B, 0x5C})  # VK_LWIN, VK_RWIN

# Talk keys made of two held modifiers (handled by Chord, not TalkKey).
CHORDS: dict[str, tuple[frozenset[int], frozenset[int]]] = {"CtrlAlt": (CTRL, ALT)}

# A chord counts once both keys have been held this long with nothing else pressed. Typing
# AltGr + e (Windows sends Ctrl + Alt for AltGr) or Ctrl + Alt + T never gets this far.
CHORD_HOLD_S = 0.18
# Ctrl twice: each press at most this long, the second starting this soon after the first ends.
TAP_MAX_S = 0.3
DOUBLE_TAP_GAP_S = 0.4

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
VK_PACKET = 0xE7  # Unicode characters sent with KEYEVENTF_UNICODE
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


class Chord:
    """Two keys held together (Ctrl + Alt, Ctrl + Win), from either side of the keyboard.

    feed() returns "arm" once both are down: the caller calls fire() CHORD_HOLD_S later, which
    starts the press if nothing else happened meanwhile. Any other key while it is held cancels:
    it was a shortcut (Ctrl + Alt + Del), not Cue. Hold mode ends on the first release; tap mode
    toggles on each completed hold. Not thread-safe on its own.
    """

    def __init__(self, keys: tuple[frozenset[int], frozenset[int]], prefix: str, mode: str = "hold") -> None:
        self.keys = keys
        self.prefix = prefix
        self.mode = mode
        self.paused = False
        self._reset()

    def _reset(self) -> None:
        self.down: tuple[set[int], set[int]] = (set(), set())
        self.armed = False
        self.armed_at = 0.0
        self.active = False  # hold mode: start sent, end not yet
        self.toggled = False  # tap mode: talking
        self.spoiled = False  # another key went down since both were held

    def set_paused(self, paused: bool) -> None:
        self.paused = paused
        self._reset()

    def owns(self, vk: int) -> bool:
        return vk in self.keys[0] or vk in self.keys[1]

    def feed(self, vk: int, down: bool, now: float) -> str | None:
        """One key event → "arm", "<prefix>_up", "<prefix>_cancel" or None. After "arm", call
        fire(self.armed_at, later) once CHORD_HOLD_S has passed."""
        if self.paused:
            return None
        if self.owns(vk):
            side = 0 if vk in self.keys[0] else 1
            if down:
                was = (bool(self.down[0]), bool(self.down[1]))
                self.down[side].add(vk)
                both = bool(self.down[0]) and bool(self.down[1])
                if both and not all(was) and not self.spoiled and not self.active:
                    self.armed = True
                    self.armed_at = now
                    return "arm"
                return None
            self.down[side].discard(vk)
            if self.down[side]:
                return None
            self.armed = False
            if not self.down[0] and not self.down[1]:
                self.spoiled = False
            if self.active:
                self.active = False
                return f"{self.prefix}_up"
            return None
        if not down or not (self.down[0] and self.down[1]):
            return None
        # Another key while both are held: a different shortcut.
        self.spoiled = True
        self.armed = False
        if self.active:
            self.active = False
            return f"{self.prefix}_cancel"
        return None

    def fire(self, armed_at: float, now: float) -> str | None:
        """The hold delay passed: "<prefix>_down" / "_up" (tap mode toggles), or None."""
        if self.paused or not self.armed or self.spoiled or self.armed_at != armed_at:
            return None
        if not (self.down[0] and self.down[1]) or now - armed_at < CHORD_HOLD_S - 0.005:
            return None
        self.armed = False
        if self.mode == "hold":
            self.active = True
            return f"{self.prefix}_down"
        self.toggled = not self.toggled
        return f"{self.prefix}_down" if self.toggled else f"{self.prefix}_up"


class DoubleTap:
    """Two quick presses of one key (Ctrl) with nothing else in between → "prompt"."""

    def __init__(self, keys: frozenset[int] = CTRL) -> None:
        self.keys = keys
        self.down_at: float | None = None
        self.clean = False
        self.last_tap_end = float("-inf")

    def feed(self, vk: int, down: bool, now: float) -> str | None:
        if vk not in self.keys:
            if down:
                self.clean = False
                self.last_tap_end = float("-inf")
            return None
        if down:
            if self.down_at is None:  # not auto-repeat
                self.down_at = now
                self.clean = True
            return None
        if self.down_at is None:
            return None
        down_at, self.down_at = self.down_at, None
        if not self.clean or now - down_at > TAP_MAX_S:
            self.last_tap_end = float("-inf")
            return None
        if down_at - self.last_tap_end <= DOUBLE_TAP_GAP_S:
            self.last_tap_end = float("-inf")
            return "prompt"
        self.last_tap_end = now
        return None


class HotkeyListener:
    """Runs the keyboard hook in its own thread and calls `emit(event_name)`."""

    def __init__(self, emit: Callable[[str], None]) -> None:
        self._emit = emit
        self._talk: TalkKey | Chord = Chord(CHORDS["CtrlAlt"], "talk")
        self._dictate = Chord((CTRL, WIN), "dictate")
        self._prompt = DoubleTap()
        self._paused = False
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
        log.info("keyboard hook on")

    def stop(self) -> None:
        if self._listener is not None:
            self._listener.stop()
            self._listener = None

    def set_key(self, key: str, mode: str) -> None:
        if key not in CHORDS and key not in VK_BY_KEY:
            raise ValueError(f"unknown talk key {key!r}")
        with self._lock:
            talk = Chord(CHORDS[key], "talk", mode) if key in CHORDS else TalkKey(key, mode)
            talk.set_paused(self._paused)
            self._talk = talk
        log.info("talk key %s, %s", key, mode)

    def set_paused(self, paused: bool) -> None:
        # Pause stops voice (talking and dictation). Ctrl twice still opens the Ask box.
        with self._lock:
            self._paused = paused
            self._talk.set_paused(paused)
            self._dictate.set_paused(paused)
        log.info("paused" if paused else "resumed")

    def _fire(self, chord: Chord, armed_at: float) -> None:
        """Timer thread: a chord has been held CHORD_HOLD_S."""
        with self._lock:
            name = chord.fire(armed_at, time.monotonic())
        if not name:
            return
        # Still holding Win / Alt: a masked press stops their release from opening Start or the
        # menu bar of the app underneath.
        sendkeys.send_mask()
        self._emit(name)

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
        vk = data.vkCode
        # Our own masking press and typed dictation (VK_PACKET) are never shortcuts, even in dev
        # runs that let synthetic keys through: the mask would cancel the chord it protects.
        if vk in (sendkeys.VK_MASK, VK_PACKET):
            return False
        now = time.monotonic()
        names: list[str] = []
        arms: list[tuple[Chord, float]] = []
        with self._lock:
            for machine in (self._talk, self._dictate):
                if isinstance(machine, Chord):
                    name = machine.feed(vk, down, now)
                    if name == "arm":
                        arms.append((machine, machine.armed_at))
                    elif name:
                        names.append(name)
                elif name := machine.feed(vk, down, now):
                    names.append(name)
            if name := self._prompt.feed(vk, down, now):
                names.append(name)
            talk_vk = self._talk.vk if isinstance(self._talk, TalkKey) else -1
            suppress = isinstance(self._talk, TalkKey) and self._talk.suppresses(vk)
        for name in names:
            self._emit(name)
        for chord, armed_at in arms:
            timer = threading.Timer(CHORD_HOLD_S, self._fire, (chord, armed_at))
            timer.daemon = True
            timer.start()
        if not names and down and self._activity and vk != talk_vk:
            if now - self._last_activity >= ACTIVITY_EVERY_S:
                self._last_activity = now
                self._emit("key")
        if suppress and self._listener is not None:
            self._listener.suppress_event()  # raises; pynput swallows the key system-wide
        return False  # we never need pynput's on_press / on_release callbacks
