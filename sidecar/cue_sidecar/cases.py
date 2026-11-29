"""Eval cases: a `Capture` saved to disk and read back, so server/evals can rebuild the model's
input with today's `snapshot.build()` instead of a frozen copy of an old one.

What is saved is already redacted: sensitive fields are blurred in the full-resolution image
and their names dropped, and the window keeps no title and no exe path (both can name the
user's files or folders). Look at the PNG before sharing a case anyway: it is your screen.
"""

from __future__ import annotations

import io
import ntpath
from dataclasses import replace

from PIL import Image

from . import foreground, redact
from .protocol import Display, Point, Rect
from .snapshot import Capture, account_names, as_element, sensitive_rects
from .uia import RawElement

VERSION = 2


def _rect(d: dict) -> Rect:
    return Rect(**d)


def raw_to_dict(el: RawElement) -> dict:
    return {
        "index": el.index,
        "name": el.name,
        "role": el.role,
        "rect": el.rect.model_dump(),
        "enabled": el.enabled,
        "is_password": el.is_password,
        "help": el.help,
        "shortcut": el.shortcut,
        "state": el.state,
        "focused": el.focused,
    }


def raw_from_dict(d: dict) -> RawElement:
    return RawElement(
        index=d["index"],
        name=d["name"],
        role=d["role"],
        rect=_rect(d["rect"]),
        enabled=d["enabled"],
        is_password=d["is_password"],
        help=d.get("help", ""),
        shortcut=d.get("shortcut", ""),
        state=d.get("state", ""),
        focused=d.get("focused", False),
    )


def scrub_raw(raw: list[RawElement]) -> list[RawElement]:
    """Same elements, with the names of sensitive ones removed and account details masked
    (redact.scrub for raw ones)."""
    names = account_names(raw)
    out = []
    for el in raw:
        e = as_element(el)
        if (el.name or el.help) and redact.is_sensitive(e):
            el = replace(el, name="", help="")
        elif redact.is_private(e, names):
            el = replace(el, name=redact.mask(el.name, names), help=redact.mask(el.help, names))
        out.append(el)
    return out


def dump(cap: Capture) -> tuple[bytes, dict]:
    """PNG bytes and JSON-ready data for a capture, redacted."""
    img = redact.apply(cap.image, sensitive_rects(cap.raw), cap.display.bounds, 1.0)
    buf = io.BytesIO()
    img.save(buf, format="PNG", compress_level=6)
    w = cap.window
    window = None
    if w is not None:
        window = {
            "hwnd": w.hwnd,
            "pid": w.pid,
            "exe": ntpath.basename(w.exe),
            "class_name": w.class_name,
            "rect": w.rect.model_dump(),
            "app_name": w.app_name,
        }
    data = {
        "version": VERSION,
        "display": cap.display.model_dump(mode="json"),
        "pointer": cap.pointer.model_dump(),
        "window": window,
        "app_rects": [r.model_dump() for r in cap.app_rects],
        "raw": [raw_to_dict(el) for el in scrub_raw(cap.raw)],
        "timings_ms": {k: round(v, 1) for k, v in cap.timings_ms.items()},
    }
    return buf.getvalue(), data


def load(data: dict, png: bytes) -> Capture:
    if data.get("version") != VERSION:
        raise ValueError(f"case format {data.get('version')!r}, expected {VERSION}; record it again")
    w = data.get("window")
    window = None
    if w is not None:
        window = foreground.Window(
            hwnd=w["hwnd"],
            pid=w["pid"],
            exe=w["exe"],
            title="",
            class_name=w["class_name"],
            rect=_rect(w["rect"]),
            app_name=w["app_name"],
        )
    img = Image.open(io.BytesIO(png))
    img.load()
    return Capture(
        display=Display.model_validate(data["display"]),
        pointer=Point(**data["pointer"]),
        window=window,
        image=img.convert("RGB"),
        raw=[raw_from_dict(d) for d in data["raw"]],
        app_rects=[_rect(r) for r in data.get("app_rects", [])],
        timings_ms=data.get("timings_ms", {}),
    )
