import pytest

from app.ai.schema import AskRequest
from app.config import Settings

# Tests never read server/.env: results must not depend on (or load) a developer's real keys.
Settings.model_config["env_file"] = None


def snapshot_dict(elements=None):
    return {
        "app_name": "Excel",
        "display": {"id": 1, "bounds": {"x": 0, "y": 0, "width": 1920, "height": 1080}, "scale": 1.0},
        "image_png": "iVBORw0KGgo=",
        "image_size": {"width": 1568, "height": 882},
        "scale": 1568 / 1920,
        "elements": elements
        if elements is not None
        else [
            {"id": "e1", "name": "File", "role": "TabItem", "rect": {"x": 0, "y": 30, "width": 60, "height": 24}},
            {"id": "e2", "name": "Export", "role": "Button", "rect": {"x": 300, "y": 200, "width": 90, "height": 28}},
        ],
    }


@pytest.fixture
def req():
    return AskRequest.model_validate({"question": "How do I export this?", "snapshot": snapshot_dict()})
