"""Wire format and payload shapes. Source of truth for docs/03-contracts/protocol.md section 1.

One JSON object per line, UTF-8, flushed. stdout carries protocol messages only; logs go to
stderr. Every coordinate is in physical screen pixels.
"""

from __future__ import annotations

import json
import threading
from typing import Any, BinaryIO, Literal

from pydantic import BaseModel, ConfigDict, Field


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


# --- shapes -----------------------------------------------------------------------------------


class Point(Model):
    x: int
    y: int


class Rect(Model):
    x: int
    y: int
    width: int
    height: int

    def contains(self, px: int, py: int) -> bool:
        return self.x <= px < self.x + self.width and self.y <= py < self.y + self.height

    def intersect(self, other: Rect) -> Rect | None:
        left, top = max(self.x, other.x), max(self.y, other.y)
        right = min(self.x + self.width, other.x + other.width)
        bottom = min(self.y + self.height, other.y + other.height)
        if right <= left or bottom <= top:
            return None
        return Rect(x=left, y=top, width=right - left, height=bottom - top)

    def union(self, other: Rect) -> Rect:
        left, top = min(self.x, other.x), min(self.y, other.y)
        right = max(self.x + self.width, other.x + other.width)
        bottom = max(self.y + self.height, other.y + other.height)
        return Rect(x=left, y=top, width=right - left, height=bottom - top)

    def grow(self, by: int) -> Rect:
        return Rect(x=self.x - by, y=self.y - by, width=self.width + 2 * by, height=self.height + 2 * by)


class Size(Model):
    width: int
    height: int


class Element(Model):
    id: str
    name: str
    role: str
    rect: Rect
    enabled: bool = True
    is_password: bool = False
    # Context for the model (each empty when unknown):
    parent: str = ""  # the smallest named container around it: 'Menu "File"'
    state: str = ""  # "on", "off", "mixed", "expanded", "collapsed", "selected", comma-joined
    help: str = ""  # UIA HelpText (often the tooltip of an icon-only button)
    shortcut: str = ""  # UIA AcceleratorKey, else AccessKey
    focused: bool = False


class Display(Model):
    id: int
    bounds: Rect
    scale: float
    primary: bool = False


class Snapshot(Model):
    app_name: str
    pid: int = 0
    display: Display
    image_png: str
    image_size: Size
    scale: float
    elements: list[Element]
    # The screen area the image shows (physical px). Absent = the whole display.
    # image px = (physical px - region origin) × scale.
    region: Rect | None = None
    # Where the user's pointer is (physical px), when it means something: inside the image, and
    # the question was spoken rather than typed into Cue.
    pointer: Point | None = None


# --- method params ----------------------------------------------------------------------------

TalkKeyName = Literal["CtrlAlt", "RightCtrl", "RightAlt", "CapsLock", "F8"]
TalkMode = Literal["hold", "tap"]


class NoParams(Model):
    pass


class SnapshotParams(Model):
    pointer: Point
    exclude_pids: list[int] = Field(default_factory=list)
    hide_sensitive: bool = True
    # During a guide: look at this app's windows wherever the pointer is.
    prefer_pid: int | None = None
    # Grey out everything that isn't the app (and the taskbar). Off = the whole display.
    only_app: bool = True
    # Send only the area of the app's windows, so a big display isn't shrunk as much.
    crop_to_app: bool = True
    # Tell the model where the pointer is. Off for typed questions: the pointer is on Cue then.
    share_pointer: bool = True
    # Read the app's text with Windows OCR and add the labels UI Automation doesn't have.
    read_text: bool = True


class ZoomParams(Model):
    center: Point
    size: int = Field(default=400, ge=64, le=1200)  # physical px per side
    prefer_pid: int | None = None
    only_app: bool = True
    hide_sensitive: bool = True


class Zoom(Model):
    image_png: str
    image_size: Size
    region: Rect  # the physical area the image shows
    scale: float  # image px per physical px


class ElementRectParams(Model):
    id: str


class SetHotkeyParams(Model):
    key: TalkKeyName = "CtrlAlt"
    mode: TalkMode = "hold"


class TypeTextParams(Model):
    text: str = Field(max_length=5000)


class FocusWindowParams(Model):
    hwnd: int


class SetPausedParams(Model):
    paused: bool


class WatchClicksParams(Model):
    enabled: bool


# --- envelope ---------------------------------------------------------------------------------


class Request(Model):
    id: int | str
    method: str
    params: dict[str, Any] = Field(default_factory=dict)


class SidecarError(Exception):
    """Raised by a handler to send {"id", "error": {code, message}} back."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def result(req_id: int | str, value: Any) -> dict[str, Any]:
    return {"id": req_id, "result": _dump(value)}


def error(req_id: int | str | None, code: str, message: str) -> dict[str, Any]:
    return {"id": req_id, "error": {"code": code, "message": message}}


def event(name: str, data: Any = None) -> dict[str, Any]:
    return {"event": name, "data": _dump(data) if data is not None else {}}


def _dump(value: Any) -> Any:
    if isinstance(value, BaseModel):
        return value.model_dump(mode="json")
    if isinstance(value, dict):
        return {k: _dump(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_dump(v) for v in value]
    return value


class Writer:
    """Writes one JSON object per line. Safe to call from the hook threads and the main loop."""

    def __init__(self, stream: BinaryIO):
        self._stream = stream
        self._lock = threading.Lock()

    def write(self, msg: dict[str, Any]) -> None:
        try:
            text = json.dumps(msg, ensure_ascii=False, separators=(",", ":"))
        except (TypeError, ValueError) as exc:
            # A handler returned something JSON can't hold; answer with an error, don't die.
            text = json.dumps(error(msg.get("id"), "internal", f"unserialisable reply: {exc}"))
        line = text.encode("utf-8") + b"\n"
        with self._lock:
            try:
                self._stream.write(line)
                self._stream.flush()
            except (BrokenPipeError, OSError, ValueError):
                pass  # Electron is gone; the read loop sees EOF and exits.

    def emit(self, name: str, data: Any = None) -> None:
        self.write(event(name, data))


def parse_line(line: bytes | str) -> dict[str, Any] | None:
    """Decodes one line. Returns None for blank lines; raises ValueError for junk."""
    text = line.decode("utf-8") if isinstance(line, bytes) else line
    text = text.strip()
    if not text:
        return None
    msg = json.loads(text)
    if not isinstance(msg, dict):
        raise ValueError("message is not a JSON object")
    return msg
