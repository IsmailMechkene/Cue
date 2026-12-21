"""Entry point: `python -m cue_sidecar` (dev) or sidecar.exe (packaged).

Reads requests from stdin, one JSON object per line, and writes replies and events to stdout.
Exits when stdin closes, which is how Electron says goodbye.
"""

from __future__ import annotations

import logging
import os
import sys
import threading
from typing import BinaryIO

from . import __version__, ocr, sendkeys
from .dispatcher import Dispatcher
from .hotkey import HotkeyListener
from .mouse import ClickListener
from .snapshot import Snapshotter
from .protocol import (
    ElementRectParams,
    FocusWindowParams,
    NoParams,
    SetHotkeyParams,
    SetPausedParams,
    SidecarError,
    SnapshotParams,
    TypeTextParams,
    WatchClicksParams,
    ZoomParams,
    Writer,
    error,
    parse_line,
)

log = logging.getLogger("cue_sidecar")


def set_dpi_awareness() -> None:
    """Per-monitor DPI aware v2, so every coordinate we read or report is physical pixels."""
    if sys.platform != "win32":
        return
    import ctypes

    try:
        # DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
        if ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)):
            return
    except (AttributeError, OSError):
        pass
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)  # PROCESS_PER_MONITOR_DPI_AWARE
    except (AttributeError, OSError):
        log.warning("could not set DPI awareness; coordinates may be scaled")


class Sidecar:
    """Owns the hooks and registers every method on a dispatcher."""

    def __init__(self, writer: Writer, hooks: bool = True) -> None:
        self.writer = writer
        self.hotkey = HotkeyListener(writer.emit)
        self.clicks = ClickListener(writer.emit)
        # Windows OCR (Windows 10 and 11): created on a thread now, so the first question
        # doesn't wait for the engine. Off by itself on a Windows without an OCR language.
        reader = ocr.Reader()
        threading.Thread(target=lambda: reader.available, name="ocr-warm", daemon=True).start()
        self.snapshots = Snapshotter(on_captured=lambda: writer.emit("captured"), reader=reader)
        self.dispatcher = d = Dispatcher()
        self._hooks = hooks

        @d.method("ping", NoParams)
        def ping(_: NoParams) -> dict:
            return {"ok": True, "version": __version__}

        @d.method("snapshot", SnapshotParams)
        def snapshot(p: SnapshotParams):
            return self.snapshots.take(p)

        @d.method("zoom", ZoomParams)
        def zoom(p: ZoomParams):
            return self.snapshots.zoom(p)

        @d.method("element_rect", ElementRectParams)
        def element_rect(p: ElementRectParams):
            return self.snapshots.element_rect(p.id)

        @d.method("set_hotkey", SetHotkeyParams)
        def set_hotkey(p: SetHotkeyParams) -> dict:
            self.hotkey.set_key(p.key, p.mode)
            return {"ok": True}

        @d.method("set_paused", SetPausedParams)
        def set_paused(p: SetPausedParams) -> dict:
            self.hotkey.set_paused(p.paused)
            return {"ok": True}

        @d.method("type_text", TypeTextParams)
        def type_text(p: TypeTextParams) -> dict:
            # Dictation: types into whatever has keyboard focus, once Ctrl / Win are released.
            try:
                typed = sendkeys.type_text(p.text)
            except TimeoutError as exc:
                raise SidecarError("modifiers_held", str(exc)) from exc
            return {"ok": True, "typed": typed}

        @d.method("foreground_window", NoParams)
        def foreground_window(_: NoParams) -> dict:
            # The island remembers it before taking focus, to hand focus back on close.
            return {"hwnd": sendkeys.foreground_window()}

        @d.method("focus_window", FocusWindowParams)
        def focus_window(p: FocusWindowParams) -> dict:
            # Ctrl twice: Windows only lets the process behind the last input take the foreground.
            return {"ok": sendkeys.focus_window(p.hwnd)}

        @d.method("watch_clicks", WatchClicksParams)
        def watch_clicks(p: WatchClicksParams) -> dict:
            if self._hooks:
                self.clicks.set(p.enabled)
            # Guides also want to know that a key was pressed (never which one).
            self.hotkey.set_activity(p.enabled)
            return {"ok": True}

    def start(self) -> None:
        if self._hooks:
            self.hotkey.start()

    def stop(self) -> None:
        self.hotkey.stop()
        self.clicks.disable()


def run(stdin: BinaryIO, writer: Writer, dispatcher: Dispatcher) -> None:
    for raw in stdin:
        try:
            msg = parse_line(raw)
        except ValueError as exc:
            log.warning("bad line (%s): %r", exc, raw[:200])
            writer.write(error(None, "bad_request", "line is not a JSON object"))
            continue
        if msg is None:
            continue
        reply = dispatcher.handle(msg)
        if reply is not None:
            writer.write(reply)


def main() -> None:
    logging.basicConfig(
        stream=sys.stderr,
        level=logging.INFO,
        format="%(levelname)s %(name)s: %(message)s",
    )
    set_dpi_awareness()

    stdin = sys.stdin.buffer
    stdout = sys.stdout.buffer
    # Anything a library prints must not corrupt the protocol stream.
    sys.stdout = sys.stderr

    writer = Writer(stdout)
    # CUE_SIDECAR_NO_HOOKS=1 runs the protocol without system hooks (tests, CI).
    sidecar = Sidecar(writer, hooks=os.environ.get("CUE_SIDECAR_NO_HOOKS") != "1")
    sidecar.start()
    writer.emit("ready")
    log.info("ready (v%s)", __version__)
    try:
        run(stdin, writer, sidecar.dispatcher)
    except KeyboardInterrupt:
        pass
    finally:
        sidecar.stop()
    log.info("stdin closed, exiting")


if __name__ == "__main__":
    main()
