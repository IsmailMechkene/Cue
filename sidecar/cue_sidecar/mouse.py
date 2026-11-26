"""Mouse-down events for guide mode. The hook only exists while a guide is on screen.

Coordinates come from the low-level hook (MSLLHOOKSTRUCT.pt), which are physical pixels for a
per-monitor DPI aware process.
"""

from __future__ import annotations

import logging
import os
import threading
from typing import Callable

log = logging.getLogger(__name__)

WM_LBUTTONDOWN, WM_RBUTTONDOWN, WM_MBUTTONDOWN = 0x201, 0x204, 0x207
BUTTON_BY_MSG = {WM_LBUTTONDOWN: "left", WM_RBUTTONDOWN: "right", WM_MBUTTONDOWN: "middle"}
LLMHF_INJECTED = 0x01
# Dev and test runs only: let synthetic clicks (SendInput) count, so the app can be driven by a script.
ALLOW_INJECTED = os.environ.get("CUE_SIDECAR_ALLOW_INJECTED") == "1"


def click_event(msg: int, x: int, y: int, flags: int = 0, allow_injected: bool = False) -> dict | None:
    """Returns the `click` event data for one hook message, or None to ignore it."""
    if flags & LLMHF_INJECTED and not allow_injected:
        return None
    button = BUTTON_BY_MSG.get(msg)
    if button is None:
        return None
    return {"x": int(x), "y": int(y), "button": button}


class ClickListener:
    def __init__(self, emit: Callable[[str, dict], None]) -> None:
        self._emit = emit
        self._listener = None
        self._lock = threading.Lock()

    @property
    def enabled(self) -> bool:
        return self._listener is not None

    def enable(self) -> None:
        with self._lock:
            if self._listener is not None:
                return
            from pynput import mouse

            self._listener = mouse.Listener(win32_event_filter=self._filter)
            self._listener.daemon = True
            self._listener.start()
        log.info("mouse hook on")

    def disable(self) -> None:
        with self._lock:
            listener, self._listener = self._listener, None
        if listener is not None:
            listener.stop()
            log.info("mouse hook off")

    def set(self, enabled: bool) -> None:
        self.enable() if enabled else self.disable()

    def _filter(self, msg: int, data) -> bool:
        ev = click_event(msg, data.pt.x, data.pt.y, data.flags, ALLOW_INJECTED)
        if ev is not None:
            self._emit("click", ev)
        return False  # never feed pynput's own callbacks; never block the click
