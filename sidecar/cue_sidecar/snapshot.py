"""The `snapshot` method: the only output of the sidecar that leaves the PC.

foreground window → UI Automation (in parallel with the capture) → downscale → redact.
"""

from __future__ import annotations

import base64
import logging
import time
from concurrent.futures import ThreadPoolExecutor

from . import capture, displays, foreground, redact
from .protocol import SidecarError, Size, Snapshot, SnapshotParams
from .uia import UiaClient

log = logging.getLogger(__name__)


class Snapshotter:
    def __init__(self, uia: UiaClient | None = None) -> None:
        self.uia = uia or UiaClient()
        self._capture = ThreadPoolExecutor(max_workers=1, thread_name_prefix="capture")

    def take(self, p: SnapshotParams) -> Snapshot:
        t0 = time.perf_counter()
        try:
            all_displays = displays.list_displays()
            display = displays.display_at(all_displays, p.pointer.x, p.pointer.y)
        except (OSError, ValueError) as exc:
            raise SidecarError("capture_failed", f"no display: {exc}") from exc

        shot = self._capture.submit(capture.grab, display.bounds)
        window = foreground.window_at(p.pointer.x, p.pointer.y, p.exclude_pids, within=display.bounds)
        elements = []
        if window is not None:
            chromium = window.class_name.startswith("Chrome_WidgetWin")
            elements = self.uia.collect(window.hwnd, display.bounds, p.pointer, chromium=chromium)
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
