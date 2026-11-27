"""Mouse-down events for guide mode. The watcher only runs while a guide is on screen.

It polls the button state (GetAsyncKeyState) on its own thread instead of installing a
low-level mouse hook. A hook makes every mouse event on the system wait for this process,
and Python can only answer once it holds the GIL, which snapshot work (PNG encoding,
redaction) keeps for long stretches. While Cue was busy, the user's clicks stalled. Polling
never sits in the input path: at worst Cue notices a click a few milliseconds late.

Coordinates come from GetCursorPos, which is physical pixels for a per-monitor DPI aware
process (see __main__.set_dpi_awareness).
"""

from __future__ import annotations

import logging
import threading
from typing import Callable

log = logging.getLogger(__name__)

VK_BY_BUTTON = {"left": 0x01, "right": 0x02, "middle": 0x04}  # physical buttons
SM_SWAPBUTTON = 23
POLL_S = 0.008

DOWN, SINCE_LAST = 0x8000, 0x0001  # GetAsyncKeyState bits


def is_down(state: int) -> bool:
    """Down now, or pressed and released since the last poll (a click quicker than POLL_S)."""
    return bool(state & DOWN or state & SINCE_LAST)


def new_presses(before: dict[str, bool], now: dict[str, bool]) -> list[str]:
    """The buttons that went down between two polls."""
    return [b for b, down in now.items() if down and not before.get(b, False)]


def logical(button: str, swapped: bool) -> str:
    """GetAsyncKeyState reads physical buttons; apps see them swapped for left-handed users."""
    if not swapped:
        return button
    return {"left": "right", "right": "left"}.get(button, button)


class ClickListener:
    def __init__(self, emit: Callable[[str, dict], None]) -> None:
        self._emit = emit
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self._lock = threading.Lock()

    @property
    def enabled(self) -> bool:
        return self._thread is not None

    def enable(self) -> None:
        with self._lock:
            if self._thread is not None:
                return
            self._stop = threading.Event()
            self._thread = threading.Thread(target=self._run, args=(self._stop,), name="clicks", daemon=True)
            self._thread.start()
        log.info("click watch on")

    def disable(self) -> None:
        with self._lock:
            thread, self._thread = self._thread, None
            self._stop.set()
        if thread is not None:
            thread.join(timeout=1)
            log.info("click watch off")

    def set(self, enabled: bool) -> None:
        self.enable() if enabled else self.disable()

    def _run(self, stop: threading.Event) -> None:
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        user32.GetAsyncKeyState.restype = ctypes.c_short
        pt = wintypes.POINT()

        def poll() -> dict[str, bool]:
            return {b: is_down(user32.GetAsyncKeyState(vk) & 0xFFFF) for b, vk in VK_BY_BUTTON.items()}

        before = poll()  # also clears the "pressed since last call" bits
        while not stop.wait(POLL_S):
            now = poll()
            pressed = new_presses(before, now)
            before = now
            if not pressed:
                continue
            user32.GetCursorPos(ctypes.byref(pt))
            swapped = bool(user32.GetSystemMetrics(SM_SWAPBUTTON))
            for button in pressed:
                self._emit("click", {"x": int(pt.x), "y": int(pt.y), "button": logical(button, swapped)})
