import json

import pytest
from fastapi.testclient import TestClient

from app.ai import client as ai
from app.ai.parse import refine_answer
from app.ai.schema import REFINE_SCHEMA, RefineRequest
from app.config import Settings, get_settings
from app.main import create_app
from app.routes import refine as refine_route

REQ = {"question": "How do I export?", "say": "Click Export.", "image_png": "iVBORw0KGgo=", "image_size": {"width": 400, "height": 300}}


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ('{"found": true, "x": 120.26, "y": 40}', {"found": True, "x": 120.3, "y": 40.0}),
        ('{"found": true, "x": 500, "y": 40}', {"found": False, "x": None, "y": None}),  # outside the close-up
        ('{"found": false, "x": 1, "y": 1}', {"found": False, "x": None, "y": None}),
        ('{"found": true, "x": null, "y": 4}', {"found": False, "x": None, "y": None}),
        ("nonsense", {"found": False, "x": None, "y": None}),
    ],
)
def test_refine_answer(raw, expected):
    assert refine_answer(raw, RefineRequest.model_validate(REQ)).model_dump() == expected


def test_refine_route(monkeypatch):
    calls = []

    async def complete(system, messages, settings, schema=None):
        calls.append(schema)
        yield ai.Done(text=json.dumps({"found": True, "x": 10, "y": 20}), refused=False)

    monkeypatch.setattr(refine_route.ai, "complete", complete)
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(token_secret="t")
    c = TestClient(app)
    token = c.post("/v1/device", json={}).json()["token"]
    res = c.post("/v1/refine", json=REQ, headers={"authorization": f"Bearer {token}"})
    assert res.json() == {"found": True, "x": 10.0, "y": 20.0}
    assert calls == [REFINE_SCHEMA]
    assert c.post("/v1/refine", json=REQ).status_code == 401
