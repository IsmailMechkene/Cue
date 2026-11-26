"""Entry point: `python -m cue_sidecar` (dev) or sidecar.exe (packaged).

Reads requests from stdin, one JSON object per line, and writes replies and events to stdout.
Exits when stdin closes, which is how Electron says goodbye.
"""

from __future__ import annotations

import logging
import sys
from typing import BinaryIO

from . import __version__
from .dispatcher import Dispatcher
from .protocol import NoParams, Writer, error, parse_line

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


def build(writer: Writer) -> Dispatcher:
    """Creates the components and registers every method."""
    d = Dispatcher()

    @d.method("ping", NoParams)
    def ping(_: NoParams) -> dict:
        return {"ok": True, "version": __version__}

    return d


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
    dispatcher = build(writer)
    writer.emit("ready")
    log.info("ready (v%s)", __version__)
    try:
        run(stdin, writer, dispatcher)
    except KeyboardInterrupt:
        pass
    log.info("stdin closed, exiting")


if __name__ == "__main__":
    main()
