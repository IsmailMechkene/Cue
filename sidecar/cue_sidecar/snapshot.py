"""The `snapshot` method: the only output of the sidecar that leaves the PC.

Two halves:
- `Snapshotter.gather()` is the live part: which window, the full-resolution screenshot (only
  the app, the rest grey) and the raw UI Automation elements, read in parallel.
- `build()` is pure: it turns a `Capture` into what the model sees (element list with ids,
  downscaled image, redaction). Evals (server/evals) replay recorded captures through it, so
  a change here can be measured on the same cases.
"""

from __future__ import annotations

import base64
import logging
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

from PIL import Image

from . import capture, compose, displays, foreground, redact
from .protocol import Display, Element, Point, Rect, SidecarError, Size, Snapshot, SnapshotParams, Zoom, ZoomParams
from .uia import RawElement, UiaClient, select

log = logging.getLogger(__name__)


@dataclass
class Capture:
    """Everything read from the screen for one question, before anything is filtered."""

    display: Display
    pointer: Point
    window: foreground.Window | None
    image: Image.Image  # the display at native resolution, only-app composed if asked
    raw: list[RawElement] = field(default_factory=list)
    # The app's windows that were read: an open menu or dialog first, the main window last.
    app_rects: list[Rect] = field(default_factory=list)
    timings_ms: dict[str, float] = field(default_factory=dict)


def as_element(el: RawElement) -> Element:
    return Element(id="", name=el.name, role=el.role, rect=el.rect, enabled=el.enabled, is_password=el.is_password, help=el.help)


def _pointer_in(cap: Capture, region: Rect) -> Point | None:
    return cap.pointer if region.contains(cap.pointer.x, cap.pointer.y) else None


def sensitive_rects(raw: list[RawElement]) -> list[Rect]:
    """Every sensitive field and account detail read, not only the ones that make it into the list."""
    return redact.hidden_rects([as_element(el) for el in raw])


def account_names(raw: list[RawElement]) -> list[str]:
    """The account names on screen, found on every element read (redact.account_names)."""
    return redact.account_names([as_element(el) for el in raw])


START_NAMES = {"start", "démarrer", "inicio", "avvio", "iniciar"}


def start_button(raw: list[RawElement], display: Rect, region: Rect) -> RawElement | None:
    """The taskbar's Start button on this display when the crop leaves it out, else None."""
    for el in raw:
        if (
            el.role == "Button"
            and el.name.strip().casefold() in START_NAMES
            and el.rect.width <= 120
            and el.rect.height <= 120
            and el.rect.intersect(display) is not None
            and el.rect.intersect(region) is None
        ):
            return el
    return None


# Kept around the app's windows when cropping: their shadows, and a little context.
CROP_MARGIN = 12


def app_region(cap: Capture) -> Rect:
    """The app's windows (main window, menus, dialogs) with a margin, on this display. The whole
    display when there are none."""
    d = cap.display.bounds
    if not cap.app_rects:
        return d
    area = cap.app_rects[0]
    for r in cap.app_rects[1:]:
        area = area.union(r)
    return area.grow(CROP_MARGIN).intersect(d) or d


def build(
    cap: Capture,
    hide_sensitive: bool = True,
    crop_to_app: bool = False,
    with_pointer: bool = False,
    context: bool = False,
    with_parents: bool = False,
) -> tuple[Snapshot, dict[str, int]]:
    """What the model gets for a capture, and snapshot id → RawElement.index (for element_rect).
    Pure: no screen, no UI Automation. `crop_to_app` sends only the app's area of the display,
    `with_pointer` where the pointer is, `context` each control's state, help text, shortcut and
    focus, `with_parents` its container. Live snapshots use all but the last; the evals compare them."""
    d = cap.display.bounds
    region = app_region(cap) if crop_to_app else d
    image = cap.image
    if region != d:
        image = image.crop((region.x - d.x, region.y - d.y, region.x - d.x + region.width, region.y - d.y + region.height))
    picked = select(cap.raw, region, cap.pointer, context=context, with_parents=with_parents)
    if region != d:
        start = start_button(cap.raw, d, region)
        if start is not None:
            # Outside the image, but Windows questions start there ("Start > Settings > …").
            picked.append((Element(id=f"e{len(picked) + 1}", name=start.name.strip(), role=start.role, rect=start.rect), start.index))
    elements = [el for el, _ in picked]
    small, scale = capture.for_model(image)
    if hide_sensitive:
        small = redact.apply(small, sensitive_rects(cap.raw), region, scale)
        elements = redact.scrub(elements, account_names(cap.raw))
    snap = Snapshot(
        app_name=cap.window.app_name if cap.window else "Desktop",
        pid=cap.window.pid if cap.window else 0,
        display=cap.display,
        image_png=base64.b64encode(capture.png_bytes(small)).decode("ascii"),
        image_size=Size(width=small.size[0], height=small.size[1]),
        scale=scale,
        elements=elements,
        region=region if region != d else None,
        pointer=_pointer_in(cap, region) if with_pointer else None,
    )
    return snap, {el.id: index for el, index in picked}


def _with_rects(hwnds: list[int], windows: list[tuple[int, Rect]], main: foreground.Window | None = None) -> list[tuple[int, Rect]]:
    """hwnds in order, each with its rect from `windows` (or the main window's own)."""
    rects = dict(windows)
    if main is not None:
        rects.setdefault(main.hwnd, main.rect)
    return [(h, rects[h]) for h in hwnds if h in rects]


class Snapshotter:
    def __init__(self, uia: UiaClient | None = None, on_captured: Callable[[], None] | None = None) -> None:
        self.uia = uia or UiaClient()
        # Called the moment the screen has been grabbed, so Electron can show its overlays again.
        self.on_captured = on_captured
        self._capture = ThreadPoolExecutor(max_workers=1, thread_name_prefix="capture")

    def _target(self, p: SnapshotParams, all_displays) -> tuple[foreground.Window | None, list[tuple[int, Rect]], object]:
        """The app window to describe, the windows to read controls from (with their rects),
        and the display."""
        if p.prefer_pid:
            mine = foreground.windows_of(p.prefer_pid, p.exclude_pids)
            if mine:
                # The app's biggest window is its main one; anything above it is a menu or dialog.
                main_hwnd, main_rect = max(mine, key=lambda w: w[1].width * w[1].height)
                top_rect = mine[0][1]
                cx, cy = top_rect.x + top_rect.width // 2, top_rect.y + top_rect.height // 2
                display = displays.display_at(all_displays, cx, cy)
                window = foreground.describe(main_hwnd, main_rect)
                return window, _with_rects(foreground.app_windows(main_hwnd, mine), mine), display
        display = displays.display_at(all_displays, p.pointer.x, p.pointer.y)
        window = foreground.window_at(p.pointer.x, p.pointer.y, p.exclude_pids, within=display.bounds)
        if window is None:
            return None, [], display
        mine = foreground.windows_of(window.pid, p.exclude_pids)
        return window, _with_rects(foreground.app_windows(window.hwnd, mine), mine, window), display

    def gather(self, p: SnapshotParams) -> Capture:
        """Reads the screen: the window, the screenshot and the raw elements."""
        t0 = time.perf_counter()
        try:
            all_displays = displays.list_displays()
            window, app, display = self._target(p, all_displays)
        except (OSError, ValueError) as exc:
            raise SidecarError("capture_failed", f"no display: {exc}") from exc
        hwnds = [h for h, _r in app]

        shot = self._capture.submit(capture.grab, display.bounds)
        if self.on_captured is not None:
            shot.add_done_callback(lambda _f: self.on_captured())
        # What covers what, taken with the screenshot. Cue's own windows count as covers.
        stack = foreground.stack() if (p.only_app and window is not None) else []
        taskbars = [h for h, r, _pid, cls in stack if cls in compose.TASKBAR_CLASSES and r.intersect(display.bounds)]
        raw: list[RawElement] = []
        if window is not None:
            chromium = window.class_name.startswith("Chrome_WidgetWin")
            read = [*hwnds, *(h for h in taskbars if h not in hwnds)]
            raw = self.uia.collect_raw(read, chromium=chromium)
        t_uia = time.perf_counter()

        try:
            img = shot.result(timeout=2.0)
        except Exception as exc:  # noqa: BLE001
            raise SidecarError("capture_failed", f"screen capture failed: {exc}") from exc
        if stack:
            img = self._only_app(img, display.bounds, window, hwnds, stack)
        return Capture(
            display=display,
            pointer=p.pointer,
            window=window,
            image=img,
            raw=raw,
            app_rects=[r for _h, r in app],
            timings_ms={"uia": (t_uia - t0) * 1000, "gather": (time.perf_counter() - t0) * 1000},
        )

    def take(self, p: SnapshotParams) -> Snapshot:
        t0 = time.perf_counter()
        cap = self.gather(p)
        # A guide whose app has no window here needs the whole screen: its taskbar button is
        # how Cue brings it back.
        lost = p.prefer_pid is not None and (cap.window is None or cap.window.pid != p.prefer_pid)
        snap, ids = build(cap, p.hide_sensitive, p.crop_to_app and not lost, with_pointer=p.share_pointer, context=True)
        self.uia.keep(ids)
        # Remembered for zoom(), which redacts the same fields in its close-up.
        self._sensitive = sensitive_rects(cap.raw)
        log.info(
            "snapshot %s: %d elements, %dx%d, uia %.0f ms, total %.0f ms",
            snap.app_name,
            len(snap.elements),
            snap.image_size.width,
            snap.image_size.height,
            cap.timings_ms["uia"],
            (time.perf_counter() - t0) * 1000,
        )
        return snap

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
