from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.routes.speak import get_tts
from app.tts.client import TtsError, pick_voice


class FakeTTS:
    calls: list[tuple[str, str, float]] = []

    def __init__(self, fail: TtsError | None = None):
        self.fail = fail

    async def speak(self, text, voice, speed=1.0):
        FakeTTS.calls.append((text, voice, speed))
        if self.fail:
            raise self.fail
        yield b"ab"
        yield b"cd"


def make(fail=None):
    FakeTTS.calls.clear()
    app = create_app()
    s = Settings(token_secret="t")
    app.dependency_overrides[get_settings] = lambda: s
    app.dependency_overrides[get_tts] = lambda: (lambda: FakeTTS(fail))
    client = TestClient(app)
    token = client.post("/v1/device", json={}).json()["token"]
    return client, {"authorization": f"Bearer {token}"}


def test_pick_voice():
    assert pick_voice("aura-2-luna-en", "en-US") == "aura-2-luna-en"
    assert pick_voice("", "en-US") == "aura-2-thalia-en"
    assert pick_voice("", "en-GB") == "aura-2-pandora-en"
    assert pick_voice("not a voice", "fr-FR") == "aura-2-agathe-fr"
    assert pick_voice("", "ar") is None


def test_streams_pcm():
    client, auth = make()
    res = client.post("/v1/speak", json={"text": "Click Export.", "language": "en-US", "speed": 1.2}, headers=auth)
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("audio/L16")
    assert res.headers["x-cue-voice"] == "aura-2-thalia-en"
    assert res.headers["x-cue-sample-rate"] == "24000"
    assert res.content == b"abcd"
    assert FakeTTS.calls == [("Click Export.", "aura-2-thalia-en", 1.2)]


def test_needs_a_device_token():
    client, _ = make()
    assert client.post("/v1/speak", json={"text": "Hi"}).status_code == 401


def test_language_without_a_voice():
    client, auth = make()
    res = client.post("/v1/speak", json={"text": "مرحبا", "language": "ar"}, headers=auth)
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "no_voice"


def test_provider_errors_become_status_codes():
    client, auth = make(fail=TtsError("tts_unavailable", "off", 503))
    res = client.post("/v1/speak", json={"text": "Hi"}, headers=auth)
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "tts_unavailable"


def test_rejects_empty_and_long_text():
    client, auth = make()
    assert client.post("/v1/speak", json={"text": ""}, headers=auth).status_code == 422
    assert client.post("/v1/speak", json={"text": "a" * 2001}, headers=auth).status_code == 422
