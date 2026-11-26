"""The `snapshot` method: the only output of the sidecar that leaves the PC.

foreground window → UI Automation (in parallel with the capture) → downscale → redact.
"""

from __future__ import annotations

import base64
import logging
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

from . import capture, compose, displays, foreground, redact
from .protocol import Rect, SidecarError, Size, Snapshot, SnapshotParams, Zoom, ZoomParams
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
        # What covers what, taken with the screenshot. Cue's own windows count as covers.
        stack = foreground.stack() if (p.only_app and window is not None) else []
        taskbars = [h for h, r, _pid, cls in stack if cls in compose.TASKBAR_CLASSES and r.intersect(display.bounds)]
        elements = []
        if window is not None:
            chromium = window.class_name.startswith("Chrome_WidgetWin")
            read = [*hwnds, *(h for h in taskbars if h not in hwnds)]
            elements = self.uia.collect(read, display.bounds, p.pointer, chromium=chromium)
        t_uia = time.perf_counter()

        try:
            img = shot.result(timeout=2.0)
        except Exception as exc:  # noqa: BLE001
            raise SidecarError("capture_failed", f"screen capture failed: {exc}") from exc
        if stack:
            img = self._only_app(img, display.bounds, window, hwnds, stack)
        small, scale = capture.for_model(img)

        # Remembered for zoom(), which redacts the same fields in its close-up.
        self._sensitive = redact.sensitive_rects(elements)
        if p.hide_sensitive:
            small = redact.apply(small, self._sensitive, display.bounds, scale)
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

    def _only_app(self, img, area, window, hwnds, stack):
        """Greys out everything but the app and the taskbar; fills covered parts of the app's main
        window with its own rendering."""
        mask = compose.visible_mask(area, compose.layers_for(stack, set(hwnds)))
        patch = None
        if compose.covered(mask, area, window.rect):
            try:
                printed = capture.print_window(window.hwnd)
            except Exception as exc:  # noqa: BLE001 - a missing patch only means more grey
                log.warning("PrintWindow failed: %s", exc)
                printed = None
            if printed is not None:
                patch = (printed[0], printed[1], window.rect)
        return compose.compose(img, area, mask, patch)

    def zoom(self, p: ZoomParams) -> Zoom:
        """A full-resolution close-up around a point, for placing a guessed target precisely.
        Same privacy as snapshots: only the app (and taskbar) and no sensitive fields."""
        try:
            display = displays.display_at(displays.list_displays(), p.center.x, p.center.y)
        except (OSError, ValueError) as exc:
            raise SidecarError("capture_failed", f"no display: {exc}") from exc
        half = p.size // 2
        wanted = Rect(x=p.center.x - half, y=p.center.y - half, width=p.size, height=p.size)
        region = wanted.intersect(display.bounds)
        if region is None:
            raise SidecarError("bad_params", "center is off screen")
        shot = self._capture.submit(capture.grab, region)
        if self.on_captured is not None:
            shot.add_done_callback(lambda _f: self.on_captured())
        stack = foreground.stack() if p.only_app else []
        try:
            img = shot.result(timeout=2.0)
        except Exception as exc:  # noqa: BLE001
            raise SidecarError("capture_failed", f"screen capture failed: {exc}") from exc
        if stack:
            pid = p.prefer_pid or self._pid_at(stack, p.center.x, p.center.y)
            keep = {h for h, _r, wpid, _c in stack if wpid == pid}
            mask = compose.visible_mask(region, compose.layers_for(stack, keep))
            img = compose.compose(img, region, mask)
        if p.hide_sensitive:
            img = redact.apply(img, getattr(self, "_sensitive", []), region, 1.0)
        return Zoom(
            image_png=base64.b64encode(capture.png_bytes(img)).decode("ascii"),
            image_size=Size(width=img.size[0], height=img.size[1]),
            region=region,
            scale=1.0,
        )

    @staticmethod
    def _pid_at(stack, x: int, y: int) -> int | None:
        for _h, r, pid, _c in stack:
            if r.contains(x, y):
                return pid
        return None

    def element_rect(self, eid: str):
        rect = self.uia.element_rect(eid)
        if rect is None:
            raise SidecarError("not_found", f"element {eid} is gone")
        return {"rect": rect}
