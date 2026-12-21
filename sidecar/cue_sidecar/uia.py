"""UI Automation: the clickable and labelled elements of one window, with exact bounds.

All COM objects live on one worker thread (MTA) and never leave it; callers get plain data
back and refer to elements by snapshot id. Every call has a time budget. If a provider hangs,
the worker is abandoned and a fresh one serves the next call.

`select()` is the pure part (filtering, dedupe, ranking, ids) and is unit-tested.
"""

from __future__ import annotations

import logging
import math
import queue
import re
import sys
import threading
import time
from concurrent.futures import Future
from concurrent.futures import TimeoutError as FutureTimeout
from dataclasses import dataclass, replace
from typing import Any, Callable

from .protocol import Element, Point, Rect

log = logging.getLogger(__name__)

LIMIT = 300
NAME_MAX = 100
COLLECT_BUDGET_S = 1.5
RECT_BUDGET_S = 0.6

# UIA control type ids → role names.
ROLE: dict[int, str] = {
    50000: "Button", 50001: "Calendar", 50002: "CheckBox", 50003: "ComboBox", 50004: "Edit",
    50005: "Hyperlink", 50006: "Image", 50007: "ListItem", 50008: "List", 50009: "Menu",
    50010: "MenuBar", 50011: "MenuItem", 50012: "ProgressBar", 50013: "RadioButton",
    50014: "ScrollBar", 50015: "Slider", 50016: "Spinner", 50017: "StatusBar", 50018: "Tab",
    50019: "TabItem", 50020: "Text", 50021: "ToolBar", 50022: "ToolTip", 50023: "Tree",
    50024: "TreeItem", 50025: "Custom", 50026: "Group", 50027: "Thumb", 50028: "DataGrid",
    50029: "DataItem", 50030: "Document", 50031: "SplitButton", 50032: "Window", 50033: "Pane",
    50034: "Header", 50035: "HeaderItem", 50036: "Table", 50037: "TitleBar", 50038: "Separator",
    50039: "SemanticZoom", 50040: "AppBar",
}
INTERACTIVE = {
    "Button", "CheckBox", "ComboBox", "Edit", "Hyperlink", "ListItem", "MenuItem", "RadioButton",
    "Slider", "Spinner", "SplitButton", "TabItem", "TreeItem", "DataItem", "HeaderItem", "Calendar",
}
# Unnamed, these are layout; named, they are labels worth pointing at, unless they cover
# a large part of the screen (whole panes, documents).
CONTAINERS = {"Pane", "Window", "Custom", "Group", "Document", "List", "Tree", "Table", "DataGrid", "Tab", "MenuBar", "ToolBar", "AppBar"}
NEVER = {"ScrollBar", "Thumb", "Separator", "ToolTip", "TitleBar", "ProgressBar"}
BIG_FRACTION = 0.25

# Named containers that make a useful "in ..." for the controls inside them.
PARENT_ROLES = {
    "Menu", "MenuBar", "ToolBar", "Group", "Tab", "List", "Tree", "Pane", "Window", "Custom",
    "Table", "DataGrid", "AppBar", "StatusBar", "Header",
}
PARENT_MAX_FRACTION = 0.5  # bigger ones are the whole app, which says nothing
PARENT_NAME_MAX = 40
HELP_MAX = 80
SHORTCUT_MAX = 30

# UIA property ids
P_BOUNDS, P_TYPE, P_NAME, P_ENABLED, P_PASSWORD, P_OFFSCREEN = 30001, 30003, 30005, 30010, 30019, 30022
P_ACCELERATOR, P_ACCESS_KEY, P_FOCUSED, P_HELP = 30006, 30007, 30008, 30013
P_EXPAND, P_SELECTED, P_TOGGLE = 30070, 30079, 30086
# Is…PatternAvailable: without the pattern, the values above are defaults (toggle 2, leaf 3).
P_HAS_EXPAND, P_HAS_SELECTION_ITEM, P_HAS_TOGGLE = 30028, 30036, 30041
TREE_SCOPE_DESCENDANTS = 4

TOGGLE = {0: "off", 1: "on", 2: "mixed"}
EXPAND = {0: "collapsed", 1: "expanded", 2: "expanded"}  # 3 = leaf: nothing to expand


@dataclass(frozen=True)
class RawElement:
    index: int  # position in the worker's last result, used to keep the live reference
    name: str
    role: str
    rect: Rect
    enabled: bool
    is_password: bool
    help: str = ""
    shortcut: str = ""
    state: str = ""
    focused: bool = False


def _cut(text: str, limit: int) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    return text if len(text) <= limit else text[: limit - 1] + "…"


def state_of(toggle: Any, expand: Any, selected: Any) -> str:
    """UIA pattern values → "on", "expanded", "selected"…; None for a pattern the element lacks."""
    parts = []
    if isinstance(toggle, int) and not isinstance(toggle, bool) and toggle in TOGGLE:
        parts.append(TOGGLE[toggle])
    if isinstance(expand, int) and not isinstance(expand, bool) and expand in EXPAND:
        parts.append(EXPAND[expand])
    if selected is True:
        parts.append("selected")
    return ", ".join(parts)


def parents(kept: list[RawElement], raw: list[RawElement], display: Rect) -> dict[int, str]:
    """RawElement.index → the smallest named container whose box holds it ('Menu "File"').
    From the boxes alone, so it needs no extra UI Automation calls."""
    limit = PARENT_MAX_FRACTION * display.width * display.height
    boxes = []
    for el in raw:
        name = clean_name(el.name)
        area = el.rect.width * el.rect.height
        if name and el.role in PARENT_ROLES and 0 < area <= limit:
            boxes.append((area, el, name))
    boxes.sort(key=lambda b: b[0])
    out: dict[int, str] = {}
    for el in kept:
        r = el.rect
        for _area, box, name in boxes:
            b = box.rect
            if box.index == el.index or b == r or name == el.name:
                continue
            if b.x <= r.x and b.y <= r.y and b.x + b.width >= r.x + r.width and b.y + b.height >= r.y + r.height:
                out[el.index] = f'{box.role} "{_cut(name, PARENT_NAME_MAX)}"'
                break
    return out


def clean_name(name: str) -> str:
    name = re.sub(r"\s+", " ", name or "").strip()
    return name if len(name) <= NAME_MAX else name[: NAME_MAX - 1] + "…"


def select(
    raw: list[RawElement],
    display: Rect,
    pointer: Point | None = None,
    limit: int = LIMIT,
    context: bool = False,
    with_parents: bool = False,
) -> list[tuple[Element, int]]:
    """Keeps pointable, on-screen elements; returns (Element with id, raw index) in tree order.
    `context` adds each one's state, help text, shortcut and focus; `with_parents` its container
    (off in the app: it didn't help in the evals, see docs/06-tests/evaluation.md)."""
    display_area = display.width * display.height
    kept: list[RawElement] = []
    seen: set[tuple[str, int, int, int, int]] = set()
    for el in raw:
        if el.role in NEVER or el.rect.width < 2 or el.rect.height < 2:
            continue
        if el.rect.intersect(display) is None:
            continue
        name = clean_name(el.name)
        interactive = el.role in INTERACTIVE
        if not interactive:
            if not name:
                continue
            if el.role in CONTAINERS and el.rect.width * el.rect.height > BIG_FRACTION * display_area:
                continue
        key = (name, el.rect.x, el.rect.y, el.rect.width, el.rect.height)
        if name and key in seen:
            continue  # Chromium nests a group and its text with the same label and bounds
        seen.add(key)
        kept.append(replace(el, name=name))

    if len(kept) > limit:
        def rank(el: RawElement) -> tuple[int, float]:
            dist = 0.0
            if pointer is not None:
                cx, cy = el.rect.x + el.rect.width / 2, el.rect.y + el.rect.height / 2
                dist = math.hypot(cx - pointer.x, cy - pointer.y)
            return (0 if el.role in INTERACTIVE else 1, dist)

        chosen = {id(el) for el in sorted(kept, key=rank)[:limit]}
        kept = [el for el in kept if id(el) in chosen]

    up = parents(kept, raw, display) if with_parents else {}

    def extra(el: RawElement) -> dict:
        if not context:
            return {}
        return {"parent": up.get(el.index, ""), "state": el.state, "help": el.help, "shortcut": el.shortcut, "focused": el.focused}

    return [
        (
            Element(
                id=f"e{i}",
                name=el.name,
                role=el.role,
                rect=el.rect,
                enabled=el.enabled,
                is_password=el.is_password,
                **extra(el),
            ),
            el.index,
        )
        for i, el in enumerate(kept, start=1)
    ]


# --- COM worker ---------------------------------------------------------------------------------


class _Worker(threading.Thread):
    def __init__(self) -> None:
        super().__init__(name="uia", daemon=True)
        self.jobs: queue.Queue[tuple[Callable[[], Any], Future]] = queue.Queue()
        self.uia = None
        self.mod = None
        self.last: list = []  # IUIAutomationElement per RawElement.index of the last collect
        self.refs: dict[str, Any] = {}  # snapshot id → IUIAutomationElement

    def run(self) -> None:
        sys.coinit_flags = 0  # COINIT_MULTITHREADED, read by comtypes on first import
        import comtypes
        import comtypes.client

        comtypes.CoInitializeEx(comtypes.COINIT_MULTITHREADED)
        try:
            self.mod = comtypes.client.GetModule("UIAutomationCore.dll")
            self.uia = comtypes.client.CreateObject(self.mod.CUIAutomation8, interface=self.mod.IUIAutomation)
        except Exception as exc:  # noqa: BLE001
            log.error("UI Automation unavailable: %s", exc)
            self.uia = None
        while True:
            fn, fut = self.jobs.get()
            if fut.set_running_or_notify_cancel():
                try:
                    fut.set_result(fn())
                except BaseException as exc:  # noqa: BLE001
                    fut.set_exception(exc)

    def submit(self, fn: Callable[[], Any]) -> Future:
        fut: Future = Future()
        self.jobs.put((fn, fut))
        return fut

    # These run on the worker thread.

    def collect(self, hwnds: list[int], chromium: bool) -> list[RawElement]:
        """Elements of several windows (an app's open menu or dialog first, then its main
        window), as one list with one index space."""
        if self.uia is None:
            return []
        cache = self.uia.CreateCacheRequest()
        for prop in (P_BOUNDS, P_TYPE, P_NAME, P_ENABLED, P_PASSWORD, P_ACCELERATOR, P_ACCESS_KEY, P_FOCUSED, P_HELP, P_EXPAND, P_SELECTED, P_TOGGLE, P_HAS_EXPAND, P_HAS_SELECTION_ITEM, P_HAS_TOGGLE):
            cache.AddProperty(prop)
        on_screen = self.uia.CreatePropertyCondition(P_OFFSCREEN, False)
        self.last = []
        self.refs = {}
        out: list[RawElement] = []
        for hwnd in hwnds:
            try:
                root = self.uia.ElementFromHandle(hwnd)
                found = root.FindAllBuildCache(TREE_SCOPE_DESCENDANTS, on_screen, cache)
                if chromium and found.Length < 30:
                    # Chromium builds its accessibility tree on the first query; ask again once.
                    time.sleep(0.25)
                    found = root.FindAllBuildCache(TREE_SCOPE_DESCENDANTS, on_screen, cache)
            except Exception as exc:  # noqa: BLE001 - a pop-up can close mid-walk
                log.debug("UIA failed for window %s: %s", hwnd, exc)
                continue
            for i in range(found.Length):
                el = found.GetElement(i)
                raw = self._raw(el, len(self.last))
                if raw is not None:
                    self.last.append(el)
                    out.append(raw)
        return out

    def _raw(self, el, index: int) -> RawElement | None:
        try:
            r = el.CachedBoundingRectangle
            name = el.CachedName or ""
            help_text = _cut(_text(el, P_HELP), HELP_MAX)
            return RawElement(
                index=index,
                name=name,
                role=ROLE.get(el.CachedControlType, "Custom"),
                rect=Rect(x=r.left, y=r.top, width=r.right - r.left, height=r.bottom - r.top),
                enabled=bool(el.CachedIsEnabled),
                is_password=bool(el.CachedIsPassword),
                help="" if help_text.casefold() == name.strip().casefold() else help_text,
                shortcut=_cut(_text(el, P_ACCELERATOR) or _text(el, P_ACCESS_KEY), SHORTCUT_MAX),
                state=state_of(
                    _value(el, P_TOGGLE) if _value(el, P_HAS_TOGGLE) is True else None,
                    _value(el, P_EXPAND) if _value(el, P_HAS_EXPAND) is True else None,
                    _value(el, P_SELECTED) if _value(el, P_HAS_SELECTION_ITEM) is True else None,
                ),
                focused=_value(el, P_FOCUSED) is True,
            )
        except Exception:  # noqa: BLE001 - element vanished mid-read
            return None

    def keep(self, ids: dict[str, int]) -> None:
        self.refs = {eid: self.last[i] for eid, i in ids.items() if i < len(self.last)}
        self.last = []

    def rect(self, eid: str) -> Rect | None:
        el = self.refs.get(eid)
        if el is None:
            return None
        try:
            r = el.CurrentBoundingRectangle
        except Exception:  # noqa: BLE001 - UIA_E_ELEMENTNOTAVAILABLE and friends
            return None
        if r.right <= r.left or r.bottom <= r.top:
            return None
        return Rect(x=r.left, y=r.top, width=r.right - r.left, height=r.bottom - r.top)


def _value(el, prop: int) -> Any:
    """A cached property; None when it can't be read. Unsupported ones come back as a COM object."""
    try:
        return el.GetCachedPropertyValue(prop)
    except Exception:  # noqa: BLE001
        return None


def _text(el, prop: int) -> str:
    v = _value(el, prop)
    return v if isinstance(v, str) else ""


class UiaClient:
    def __init__(self) -> None:
        self._worker: _Worker | None = None
        self._lock = threading.Lock()

    def _get(self) -> _Worker:
        with self._lock:
            if self._worker is None:
                self._worker = _Worker()
                self._worker.start()
            return self._worker

    def _run(self, fn: Callable[[_Worker], Any], budget: float, default: Any) -> Any:
        worker = self._get()
        fut = worker.submit(lambda: fn(worker))
        try:
            return fut.result(timeout=budget)
        except FutureTimeout:
            log.warning("UI Automation took over %.1f s; starting a fresh worker", budget)
            fut.cancel()
            with self._lock:
                if self._worker is worker:
                    self._worker = None  # the stuck thread finishes (or not) on its own
            return default
        except Exception as exc:  # noqa: BLE001
            log.warning("UI Automation failed: %s", exc)
            return default

    def collect_raw(self, hwnds: int | list[int], chromium: bool = False) -> list[RawElement]:
        """Every element of one window, or of several (topmost first), unfiltered. The live
        references stay on the worker until keep() says which ones to hold on to."""
        hwnd_list = [hwnds] if isinstance(hwnds, int) else list(hwnds)
        return self._run(lambda w: w.collect(hwnd_list, chromium), COLLECT_BUDGET_S, [])

    def keep(self, ids: dict[str, int]) -> None:
        """Snapshot id → RawElement.index, for element_rect() to re-read later."""
        self._run(lambda w: w.keep(ids), RECT_BUDGET_S, None)

    def collect(self, hwnds: int | list[int], display: Rect, pointer: Point | None, chromium: bool = False) -> list[Element]:
        """Elements of one window, or of several (topmost first) in one list."""
        picked = select(self.collect_raw(hwnds, chromium), display, pointer)
        self.keep({el.id: index for el, index in picked})
        return [el for el, _ in picked]

    def element_rect(self, eid: str) -> Rect | None:
        return self._run(lambda w: w.rect(eid), RECT_BUDGET_S, None)
