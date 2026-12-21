"""Payload shapes. Source of truth for docs/03-contracts/protocol.md section 2.

`AskRequest` and `Answer` are what Electron sends and receives. `MODEL_SCHEMA` is the flat
shape the model fills in (structured outputs); `parse.answer()` turns it into an `Answer`.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

# --- from the sidecar (docs/03-contracts/protocol.md section 1) ---------------------------------------------


class Rect(BaseModel):
    x: int
    y: int
    width: int
    height: int


class Size(BaseModel):
    width: int
    height: int


class Point(BaseModel):
    x: int
    y: int


class Element(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    name: str = ""
    role: str = ""
    rect: Rect
    enabled: bool = True
    is_password: bool = False
    # Context from the sidecar; empty when the app doesn't say (docs/03-contracts/protocol.md).
    parent: str = Field(default="", max_length=120)
    state: str = Field(default="", max_length=60)
    help: str = Field(default="", max_length=200)
    shortcut: str = Field(default="", max_length=60)
    focused: bool = False


class Display(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: int = 0
    bounds: Rect
    scale: float = 1.0


class Snapshot(BaseModel):
    model_config = ConfigDict(extra="ignore")
    app_name: str = ""
    pid: int = 0  # the app's process; evals compare it with the expected window
    display: Display
    image_png: str = Field(repr=False)
    image_size: Size
    scale: float = Field(gt=0)
    elements: list[Element] = Field(default_factory=list, max_length=400)
    # The screen area the image shows; absent = the whole display (docs/03-contracts/protocol.md).
    region: Rect | None = None
    # Where the user's pointer is (physical px); absent when it says nothing (typed questions).
    pointer: Point | None = None

    def origin(self) -> Rect:
        """Where image px (0, 0) is on screen: image px = (physical - origin) × scale."""
        return self.region or self.display.bounds


# --- request ------------------------------------------------------------------------------------


class Turn(BaseModel):
    question: str = Field(max_length=2000)
    answer: str = Field(max_length=2000)


class GuideRef(BaseModel):
    steps: list[str] = Field(min_length=1, max_length=20)
    index: int = Field(ge=0)

    @model_validator(mode="after")
    def index_in_range(self) -> GuideRef:
        if self.index >= len(self.steps):
            raise ValueError("guide.index is past the last step")
        return self


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    snapshot: Snapshot | None = None
    turns: list[Turn] = Field(default_factory=list, max_length=4)
    guide: GuideRef | None = None
    # The app the question is about, when that's known and may not be the one on screen
    # (a guide re-checking or re-planning after the user switched windows).
    app: str | None = Field(default=None, max_length=80)
    # The user's Windows: "10", "11" or the OS build ("10.0.22631"), for the Settings reference.
    windows: str | None = Field(default=None, max_length=20)


# --- answer -------------------------------------------------------------------------------------


class Target(BaseModel):
    """Exactly one form: {"element_id"} or {"x", "y"} (screenshot image px)."""

    element_id: str | None = None
    x: float | None = None
    y: float | None = None

    @model_validator(mode="after")
    def one_form(self) -> Target:
        by_id = self.element_id is not None
        by_point = self.x is not None and self.y is not None
        if by_id == by_point or (not by_id and (self.x is None) != (self.y is None)):
            raise ValueError("target needs either element_id or both x and y")
        return self

    def wire(self) -> dict:
        return {"element_id": self.element_id} if self.element_id is not None else {"x": self.x, "y": self.y}


class Step(BaseModel):
    say: str
    target: Target | None = None
    irreversible: bool = False

    def wire(self) -> dict:
        return {"say": self.say, "target": self.target.wire() if self.target else None, "irreversible": self.irreversible}


GuideStatus = Literal["ready", "done", "off_track"]


class Answer(BaseModel):
    say: str
    target: Target | None = None
    irreversible: bool = False
    steps: list[Step] = Field(default_factory=list)
    kind: Literal["point", "info"] = "point"
    # Only on guide re-targeting replies: is the step's control here (ready), has the step
    # already happened (done), or does the screen not fit the plan any more (off_track)?
    guide_status: GuideStatus | None = None
    # Short questions the user might ask next, offered as chips under the island.
    follow_ups: list[str] = Field(default_factory=list)

    def wire(self) -> dict:
        out = {
            "say": self.say,
            "target": self.target.wire() if self.target else None,
            "irreversible": self.irreversible,
            "steps": [s.wire() for s in self.steps],
            "kind": self.kind,
            "follow_ups": self.follow_ups,
        }
        if self.guide_status is not None:
            out["guide_status"] = self.guide_status
        return out


FALLBACK_SAY = "I couldn't find that on this screen."

# --- what the model returns ---------------------------------------------------------------------

_NULLABLE_STR = {"anyOf": [{"type": "string"}, {"type": "null"}]}
_NULLABLE_NUM = {"anyOf": [{"type": "number"}, {"type": "null"}]}

# `say` comes first so it streams first: the caption can start before targeting is done.
MODEL_SCHEMA: dict = {
    "type": "object",
    "properties": {
        "say": {"type": "string"},
        "kind": {"type": "string", "enum": ["point", "info"]},
        "element_id": _NULLABLE_STR,
        "x": _NULLABLE_NUM,
        "y": _NULLABLE_NUM,
        "irreversible": {"type": "boolean"},
        "steps": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "say": {"type": "string"},
                    "element_id": _NULLABLE_STR,
                    "x": _NULLABLE_NUM,
                    "y": _NULLABLE_NUM,
                    "irreversible": {"type": "boolean"},
                },
                "required": ["say", "element_id", "x", "y", "irreversible"],
                "additionalProperties": False,
            },
        },
        "follow_ups": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["say", "kind", "element_id", "x", "y", "irreversible", "steps", "follow_ups"],
    "additionalProperties": False,
}


# Guide re-targeting: one step on a fresh screen. `say` is a short hint for the user.
GUIDE_SCHEMA: dict = {
    "type": "object",
    "properties": {
        "say": {"type": "string"},
        "status": {"type": "string", "enum": ["ready", "done", "off_track"]},
        "element_id": _NULLABLE_STR,
        "x": _NULLABLE_NUM,
        "y": _NULLABLE_NUM,
        "irreversible": {"type": "boolean"},
    },
    "required": ["say", "status", "element_id", "x", "y", "irreversible"],
    "additionalProperties": False,
}


class ModelGuideAnswer(BaseModel):
    model_config = ConfigDict(extra="ignore")
    say: str = ""
    status: GuideStatus = "ready"
    element_id: str | None = None
    x: float | None = None
    y: float | None = None
    irreversible: bool = False


class ModelStep(BaseModel):
    model_config = ConfigDict(extra="ignore")
    say: str = ""
    element_id: str | None = None
    x: float | None = None
    y: float | None = None
    irreversible: bool = False


class ModelAnswer(BaseModel):
    model_config = ConfigDict(extra="ignore")
    say: str = ""
    kind: Literal["point", "info"] = "point"
    element_id: str | None = None
    x: float | None = None
    y: float | None = None
    irreversible: bool = False
    steps: list[ModelStep] = Field(default_factory=list)
    follow_ups: list[str] = Field(default_factory=list)


# --- refine: a close-up around a guessed point -------------------------------------------------


class RefineRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    say: str = Field(default="", max_length=500)  # the instruction Cue is about to give
    image_png: str = Field(repr=False)
    image_size: Size


REFINE_SCHEMA: dict = {
    "type": "object",
    "properties": {"found": {"type": "boolean"}, "x": _NULLABLE_NUM, "y": _NULLABLE_NUM},
    "required": ["found", "x", "y"],
    "additionalProperties": False,
}


class RefineAnswer(BaseModel):
    found: bool = False
    x: float | None = None
    y: float | None = None
