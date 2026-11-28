"""Turns the model's raw JSON into a safe `Answer`, and streams `say` while it arrives."""

from __future__ import annotations

import json
import logging
import re

from pydantic import ValidationError

from .schema import (
    FALLBACK_SAY,
    Answer,
    AskRequest,
    ModelAnswer,
    ModelGuideAnswer,
    RefineAnswer,
    RefineRequest,
    Snapshot,
    Step,
    Target,
)

log = logging.getLogger(__name__)

_FENCE = re.compile(r"^\s*```(?:json)?\s*|\s*```\s*$", re.IGNORECASE)


def answer(raw: str, req: AskRequest) -> Answer:
    """Never raises: anything malformed becomes a plain "couldn't find it" answer."""
    if req.guide is not None:
        return guide_answer(raw, req)
    try:
        data = json.loads(_FENCE.sub("", raw))
        model = ModelAnswer.model_validate(data)
    except (ValueError, ValidationError) as exc:
        log.warning("model reply was not valid JSON for the schema: %s", str(exc)[:200])
        return Answer(say=FALLBACK_SAY)

    snap = req.snapshot
    target = resolve(model.element_id, model.x, model.y, snap)
    steps = [Step(say=s.say.strip(), target=resolve(s.element_id, s.x, s.y, snap), irreversible=s.irreversible) for s in model.steps]
    steps = [s for s in steps if s.say]
    if len(steps) < 2:
        steps = []  # one step is just an answer
    elif target is None:
        target = steps[0].target

    say = model.say.strip() or (steps[0].say if steps else "") or FALLBACK_SAY
    kind = model.kind if target is None else "point"
    irreversible = model.irreversible or (bool(steps) and steps[0].irreversible)
    return Answer(say=say, target=target, irreversible=irreversible, steps=steps, kind=kind, follow_ups=follow_ups(model.follow_ups))


MAX_FOLLOW_UPS = 3
MAX_FOLLOW_UP_CHARS = 48


def follow_ups(raw: list[str]) -> list[str]:
    """At most three short, distinct questions; long or empty ones are dropped, not cut."""
    out: list[str] = []
    for q in raw:
        q = " ".join(str(q).split())
        if q and len(q) <= MAX_FOLLOW_UP_CHARS and q.casefold() not in (o.casefold() for o in out):
            out.append(q)
    return out[:MAX_FOLLOW_UPS]


def guide_answer(raw: str, req: AskRequest) -> Answer:
    """Re-targeting one guide step. Unreadable replies count as "ready, but not found"."""
    try:
        model = ModelGuideAnswer.model_validate(json.loads(_FENCE.sub("", raw)))
    except (ValueError, ValidationError) as exc:
        log.warning("guide reply was not valid JSON for the schema: %s", str(exc)[:200])
        return Answer(say="", guide_status="ready")
    target = resolve(model.element_id, model.x, model.y, req.snapshot) if model.status == "ready" else None
    return Answer(
        say=model.say.strip(),
        target=target,
        irreversible=model.irreversible and target is not None,
        guide_status=model.status,
    )


def resolve(element_id: str | None, x: float | None, y: float | None, snap: Snapshot | None) -> Target | None:
    """A target only if it points at something real: a known element, or a point in the image.
    A point that lands on a known element becomes that element, so the ring fits it exactly."""
    if snap is None:
        return None
    if element_id and any(e.id == element_id for e in snap.elements):
        return Target(element_id=element_id)
    if x is not None and y is not None and 0 <= x < snap.image_size.width and 0 <= y < snap.image_size.height:
        hit = element_at(snap, x, y)
        return Target(element_id=hit) if hit else Target(x=round(x, 1), y=round(y, 1))
    return None


# Elements this big are containers (panes, documents), not something to snap a point to.
SNAP_MAX_FRACTION = 0.05


def element_at(snap: Snapshot, x: float, y: float) -> str | None:
    """The smallest element whose box (in image px) contains the point, if it's control-sized."""
    ox, oy, s = snap.display.bounds.x, snap.display.bounds.y, snap.scale
    image_area = snap.image_size.width * snap.image_size.height
    best: tuple[float, str] | None = None
    for el in snap.elements:
        left, top = (el.rect.x - ox) * s, (el.rect.y - oy) * s
        w, h = el.rect.width * s, el.rect.height * s
        if not (left <= x <= left + w and top <= y <= top + h):
            continue
        area = w * h
        if area > SNAP_MAX_FRACTION * image_area:
            continue
        if best is None or area < best[0]:
            best = (area, el.id)
    return best[1] if best else None


class SayStream:
    """Pulls the top-level "say" string out of JSON that is still arriving.

    feed(chunk) returns the newly decoded characters of `say` (possibly ""). The schema puts
    `say` first, so the first "say" key in the stream is the top-level one.
    """

    _ESCAPES = {'"': '"', "\\": "\\", "/": "/", "b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t"}

    def __init__(self) -> None:
        self.buf = ""
        self.pos = -1  # index of the first char of the value, once found
        self.done = False

    def feed(self, chunk: str) -> str:
        self.buf += chunk
        if self.done:
            return ""
        if self.pos < 0:
            m = re.search(r'"say"\s*:\s*"', self.buf)
            if not m:
                return ""
            self.pos = m.end()
        out = []
        i = self.pos
        while i < len(self.buf):
            ch = self.buf[i]
            if ch == '"':
                self.done = True
                i += 1
                break
            if ch == "\\":
                if i + 1 >= len(self.buf):
                    break  # wait for the rest of the escape
                esc = self.buf[i + 1]
                if esc == "u":
                    if i + 6 > len(self.buf):
                        break
                    code = int(self.buf[i + 2 : i + 6], 16)
                    # Surrogate pair: wait for the low half, then combine.
                    if 0xD800 <= code < 0xDC00:
                        if i + 12 > len(self.buf):
                            break
                        low = int(self.buf[i + 8 : i + 12], 16)
                        out.append(chr(0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00)))
                        i += 12
                        continue
                    out.append(chr(code))
                    i += 6
                    continue
                out.append(self._ESCAPES.get(esc, esc))
                i += 2
                continue
            out.append(ch)
            i += 1
        self.pos = i
        return "".join(out)


def refine_answer(raw: str, req: RefineRequest) -> RefineAnswer:
    """A point inside the close-up, or found=False. Never raises."""
    try:
        a = RefineAnswer.model_validate(json.loads(_FENCE.sub("", raw)))
    except (ValueError, ValidationError):
        return RefineAnswer()
    w, h = req.image_size.width, req.image_size.height
    if not a.found or a.x is None or a.y is None or not (0 <= a.x < w and 0 <= a.y < h):
        return RefineAnswer()
    return RefineAnswer(found=True, x=round(a.x, 1), y=round(a.y, 1))
