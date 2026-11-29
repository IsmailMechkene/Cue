import json

import pytest
from fastapi.testclient import TestClient

from app.ai import client as ai
from app.ai.prompts import build_messages, element_lines, pointer_line
from app.ai.schema import AskRequest
from app.config import Settings, get_settings
from app.main import create_app
from app.routes import ask as ask_route

from .conftest import snapshot_dict

REPLY = json.dumps(
    {"say": "Click Export.", "kind": "point", "element_id": "e2", "x": None, "y": None, "irreversible": False, "steps": []}
)


def fake_complete(chunks, refused=False, error=None):
    async def complete(system, messages, settings, schema=None):
        complete.calls.append((system, messages))
        complete.schemas.append(schema)
        if error:
            raise error
        for c in chunks:
            yield ai.Delta(c)
        yield ai.Done(text="".join(chunks), refused=refused)

    complete.calls = []
    complete.schemas = []
    return complete


@pytest.fixture
def client():
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(token_secret="t", rate_limit_per_min=100)
    c = TestClient(app)
    token = c.post("/v1/device", json={}).json()["token"]
    c.headers.update({"authorization": f"Bearer {token}"})
    return c


def events(text: str):
    out = []
    for block in text.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        out.append((lines["event"], json.loads(lines["data"])))
    return out


BODY = {"question": "How do I export this?", "snapshot": snapshot_dict()}


def test_sse_streams_say_then_one_answer(client, monkeypatch):
    chunks = [REPLY[i : i + 5] for i in range(0, len(REPLY), 5)]
    fake = fake_complete(chunks)
    monkeypatch.setattr(ask_route.ai, "complete", fake)
    res = client.post("/v1/ask", json=BODY, headers={"accept": "text/event-stream"})
    assert res.status_code == 200 and res.headers["content-type"].startswith("text/event-stream")
    evs = events(res.text)
    says = [d["text"] for e, d in evs if e == "say"]
    assert "".join(says) == "Click Export." and len(says) > 1
    assert [e for e, _ in evs][-1] == "answer" and [e for e, _ in evs].count("answer") == 1
    assert evs[-1][1]["target"] == {"element_id": "e2"}
    # The image goes before the text, and the element list is in screenshot pixels.
    content = fake.calls[0][1][-1]["content"]
    assert content[0]["type"] == "image" and 'e2 Button "Export"' in content[1]["text"]


def test_plain_json_reply(client, monkeypatch):
    monkeypatch.setattr(ask_route.ai, "complete", fake_complete([REPLY]))
    res = client.post("/v1/ask", json=BODY)
    assert res.status_code == 200 and res.json()["say"] == "Click Export."


def test_upstream_error_becomes_error_event(client, monkeypatch):
    monkeypatch.setattr(ask_route.ai, "complete", fake_complete([], error=ai.AiError("upstream_busy", "busy")))
    evs = events(client.post("/v1/ask", json=BODY, headers={"accept": "text/event-stream"}).text)
    assert evs == [("error", {"code": "upstream_busy", "message": "busy"})]
    assert client.post("/v1/ask", json=BODY).status_code == 502


def test_refusal_is_a_spoken_info_answer(client, monkeypatch):
    monkeypatch.setattr(ask_route.ai, "complete", fake_complete([""], refused=True))
    a = client.post("/v1/ask", json=BODY).json()
    assert a["kind"] == "info" and a["target"] is None


def test_needs_a_token_and_a_valid_body(client, monkeypatch):
    monkeypatch.setattr(ask_route.ai, "complete", fake_complete([REPLY]))
    assert client.post("/v1/ask", json=BODY, headers={"authorization": "Bearer bad"}).status_code == 401
    assert client.post("/v1/ask", json={"question": ""}).status_code == 422


def test_turns_and_guide_shape_the_messages():
    req = AskRequest.model_validate(
        {
            **BODY,
            "turns": [{"question": "Where is export?", "answer": "In File."}],
            "guide": {"steps": ["Open File.", "Click Export."], "index": 1},
        }
    )
    msgs = build_messages(req)
    assert [m["role"] for m in msgs] == ["user", "assistant", "user"]
    assert "step 2: Click Export." in msgs[-1]["content"][-1]["text"]


def test_no_snapshot_sends_text_only():
    msgs = build_messages(AskRequest(question="What does Ctrl+Z do?"))
    assert [c["type"] for c in msgs[-1]["content"]] == ["text"]


def test_element_lines_are_in_image_pixels():
    snap = AskRequest.model_validate(
        {
            "question": "q",
            "snapshot": {
                **snapshot_dict(
                    [{"id": "e1", "name": "Save", "role": "Button", "enabled": False, "rect": {"x": -1820, "y": 100, "width": 200, "height": 50}}]
                ),
                "display": {"id": 2, "bounds": {"x": -1920, "y": 0, "width": 1920, "height": 1080}, "scale": 1.0},
                "scale": 0.5,
            },
        }
    ).snapshot
    assert element_lines(snap) == ['e1 Button "Save" [50, 50, 100, 25] (disabled)']


def test_guide_requests_use_the_guide_schema(client, monkeypatch):
    from app.ai.schema import GUIDE_SCHEMA, MODEL_SCHEMA

    reply = json.dumps({"say": "Click Export.", "status": "ready", "element_id": "e2", "x": None, "y": None, "irreversible": False})
    fake = fake_complete([reply])
    monkeypatch.setattr(ask_route.ai, "complete", fake)
    body = {**BODY, "guide": {"steps": ["Open File.", "Click Export."], "index": 1}}
    a = client.post("/v1/ask", json=body).json()
    assert a["guide_status"] == "ready" and a["target"] == {"element_id": "e2"}
    assert fake.schemas[-1] is GUIDE_SCHEMA
    client.post("/v1/ask", json=BODY)
    assert fake.schemas[-1] is MODEL_SCHEMA
    assert "Done so far: steps 1-1" in fake.calls[0][1][-1]["content"][-1]["text"]


def test_app_context_when_another_app_is_in_front():
    snap = snapshot_dict()  # app_name Excel
    msgs = build_messages(AskRequest.model_validate({"question": "Change the font", "snapshot": snap, "app": "Notepad"}))
    text = msgs[-1]["content"][-1]["text"]
    assert "the question is about Notepad, but the screen shows Excel" in text
    same = build_messages(AskRequest.model_validate({"question": "Change the font", "snapshot": snap, "app": "excel"}))
    assert "the question is about" not in same[-1]["content"][-1]["text"]


def test_element_lines_carry_container_state_shortcut_and_help():
    el = {
        "id": "e3", "name": "Bold", "role": "Button", "rect": {"x": 0, "y": 0, "width": 20, "height": 20},
        "parent": 'ToolBar "Font"', "state": "on", "focused": True, "shortcut": "Ctrl+B", "help": "Make text bold",
    }
    snap = AskRequest.model_validate({"question": "q", "snapshot": {**snapshot_dict([el]), "scale": 1.0}}).snapshot
    assert element_lines(snap) == ['e3 Button "Bold" [0, 0, 20, 20] in ToolBar "Font" (on, focused) shortcut Ctrl+B help "Make text bold"']


def test_pointer_line_names_the_smallest_element_under_it():
    els = [
        {"id": "e1", "name": "Ribbon", "role": "Group", "rect": {"x": 0, "y": 0, "width": 500, "height": 100}},
        {"id": "e2", "name": "Bold", "role": "Button", "rect": {"x": 100, "y": 20, "width": 20, "height": 20}},
    ]
    base = {**snapshot_dict(els), "scale": 0.5, "region": {"x": 50, "y": 0, "width": 800, "height": 600}}
    snap = AskRequest.model_validate({"question": "q", "snapshot": {**base, "pointer": {"x": 110, "y": 30}}}).snapshot
    assert pointer_line(snap) == 'Pointer: at (30, 15), over e2 Button "Bold".'
    off = AskRequest.model_validate({"question": "q", "snapshot": {**base, "pointer": {"x": 700, "y": 500}}}).snapshot
    assert pointer_line(off) == "Pointer: at (325, 250), over no listed element."
    assert pointer_line(AskRequest.model_validate({"question": "q", "snapshot": base}).snapshot) is None
