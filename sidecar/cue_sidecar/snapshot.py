"""The `snapshot` method: the only output of the sidecar that leaves the PC.

foreground window → UI Automation (in parallel with the capture) → downscale → redact.
"""

from __future__ import annotations

import base64
import logging
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

from . import capture, displays, foreground, redact
from .protocol import SidecarError, Size, Snapshot, SnapshotParams
from .uia import UiaClient

log = logging.getLogger(__name__)


class Snapshotter:
    def __init__(self, uia: UiaClient | None = None, on_captured: Callable[[], None] | None = None) -> None:
        self.uia = uia or UiaClient()
        # Called the moment the screen has been grabbed, so Electron can show its overlays again.
        self.on_captured = on_captured
        self._capture = ThreadPoolExecutor(max_workers=1, thread_name_prefix="capture")

    def _target(self, p: SnapshotParams, all_displays) -> tuple[foreground.Window | None, list[int], object]:
        """The app window to describe, the windows to read controls from, and the display."""
        if p.prefer_pid:
            mine = foreground.windows_of(p.prefer_pid, p.exclude_pids)
            if mine:
                # The app's biggest window is its main one; anything above it is a menu or dialog.
                main_hwnd, main_rect = max(mine, key=lambda w: w[1].width * w[1].height)
                top_rect = mine[0][1]
                cx, cy = top_rect.x + top_rect.width // 2, top_rect.y + top_rect.height // 2
                display = displays.display_at(all_displays, cx, cy)
                window = foreground.describe(main_hwnd, main_rect)
                return window, foreground.app_windows(main_hwnd, mine), display
        display = displays.display_at(all_displays, p.pointer.x, p.pointer.y)
        window = foreground.window_at(p.pointer.x, p.pointer.y, p.exclude_pids, within=display.bounds)
        if window is None:
            return None, [], display
        hwnds = foreground.app_windows(window.hwnd, foreground.windows_of(window.pid, p.exclude_pids))
        return window, hwnds, display

    def take(self, p: SnapshotParams) -> Snapshot:
        t0 = time.perf_counter()
        try:
            all_displays = displays.list_displays()
            window, hwnds, display = self._target(p, all_displays)
        except (OSError, ValueError) as exc:
            raise SidecarError("capture_failed", f"no display: {exc}") from exc

        shot = self._capture.submit(capture.grab, display.bounds)
        if self.on_captured is not None:
            shot.add_done_callback(lambda _f: self.on_captured())
        elements = []
        if window is not None:
            chromium = window.class_name.startswith("Chrome_WidgetWin")
            elements = self.uia.collect(hwnds, display.bounds, p.pointer, chromium=chromium)
        t_uia = time.perf_counter()

        try:
            img = shot.result(timeout=2.0)
        except Exception as exc:  # noqa: BLE001
            raise SidecarError("capture_failed", f"screen capture failed: {exc}") from exc
        small, scale = capture.for_model(img)

        if p.hide_sensitive:
            small = redact.apply(small, redact.sensitive_rects(elements), display.bounds, scale)
            elements = redact.scrub(elements)

        png = capture.png_bytes(small)
        app_name = window.app_name if window else "Desktop"
        log.info(
            "snapshot %s: %d elements, %dx%d, uia %.0f ms, total %.0f ms",
            app_name,
            len(elements),
            small.size[0],
            small.size[1],
            (t_uia - t0) * 1000,
            (time.perf_counter() - t0) * 1000,
        )
        return Snapshot(
            app_name=app_name,
            pid=window.pid if window else 0,
            display=display,
            image_png=base64.b64encode(png).decode("ascii"),
            image_size=Size(width=small.size[0], height=small.size[1]),
            scale=scale,
            elements=elements,
        )

    def element_rect(self, eid: str):
        rect = self.uia.element_rect(eid)
        if rect is None:
            raise SidecarError("not_found", f"element {eid} is gone")
        return {"rect": rect}
