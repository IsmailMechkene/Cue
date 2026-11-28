from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.routes.speak import get_tts
from app.tts.client import TtsError, Voice, _name_and_tone, language_code

LUNA = "A" * 20
ORION = "B" * 20


class FakeTTS:
    calls: list[tuple[str, str, str, float]] = []

    def __init__(self, fail: TtsError | None = None, voices: list[Voice] | None = None):
        self.fail = fail
        self.voices = [Voice(LUNA, "Luna", "warm"), Voice(ORION, "Orion", "calm")] if voices is None else voices

    async def list_voices(self):
        if self.fail:
            raise self.fail
        return self.voices

    async def speak(self, text, voice, language, speed=1.0):
        FakeTTS.calls.append((text, voice, language, speed))
        if self.fail:
            raise self.fail
        yield b"ab"
        yield b"cd"


def make(fail=None, voices=None, **settings):
    FakeTTS.calls.clear()
    app = create_app()
    s = Settings(token_secret="t", **settings)
    app.dependency_overrides[get_settings] = lambda: s
    app.dependency_overrides[get_tts] = lambda: (lambda: FakeTTS(fail, voices))
    client = TestClient(app)
    token = client.post("/v1/device", json={}).json()["token"]
    return client, {"authorization": f"Bearer {token}"}


def test_language_code():
    assert language_code("en-GB") == "en"
    assert language_code("ar") == "ar"
    assert language_code("he-IL") is None


def test_name_and_tone():
    assert _name_and_tone("Roger - Laid-Back, Casual, Resonant", None) == ("Roger", "laid-back, casual")
    assert _name_and_tone("Lily", {"descriptive": "warm", "accent": "british"}) == ("Lily", "warm, british")
    assert _name_and_tone("Lily", None) == ("Lily", "")


def test_unknown_configured_voice_falls_back_to_the_first():
    client, auth = make(elevenlabs_voice_id="C" * 20)
    client.post("/v1/speak", json={"text": "Hi"}, headers=auth)
    assert FakeTTS.calls[0][1] == LUNA


def test_streams_pcm_with_the_first_voice_by_default():
    client, auth = make()
    res = client.post("/v1/speak", json={"text": "Click Export.", "language": "en-US", "speed": 1.2}, headers=auth)
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("audio/L16")
    assert res.headers["x-cue-voice"] == LUNA
    assert res.headers["x-cue-sample-rate"] == "24000"
    assert res.content == b"abcd"
    assert FakeTTS.calls == [("Click Export.", LUNA, "en-US", 1.2)]


def test_uses_the_chosen_or_configured_voice():
    client, auth = make(elevenlabs_voice_id=ORION)
    client.post("/v1/speak", json={"text": "Hi"}, headers=auth)
    client.post("/v1/speak", json={"text": "Hi", "voice": LUNA}, headers=auth)
    client.post("/v1/speak", json={"text": "Hi", "voice": "aura-2-thalia-en"}, headers=auth)
    assert [c[1] for c in FakeTTS.calls] == [ORION, LUNA, ORION]


def test_voices_list_puts_the_default_first():
    client, auth = make(elevenlabs_voice_id=ORION)
    res = client.get("/v1/voices", headers=auth)
    assert res.status_code == 200
    assert res.json() == {
        "voices": [{"id": ORION, "name": "Orion", "tone": "calm"}, {"id": LUNA, "name": "Luna", "tone": "warm"}],
        "default": ORION,
    }


def test_needs_a_device_token():
    client, _ = make()
    assert client.post("/v1/speak", json={"text": "Hi"}).status_code == 401
    assert client.get("/v1/voices").status_code == 401


def test_language_without_a_voice():
    client, auth = make()
    res = client.post("/v1/speak", json={"text": "שלום", "language": "he-IL"}, headers=auth)
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "no_voice"


def test_account_without_voices():
    client, auth = make(voices=[])
    res = client.post("/v1/speak", json={"text": "Hi"}, headers=auth)
    assert res.status_code == 503


def test_provider_errors_become_status_codes():
    client, auth = make(fail=TtsError("tts_unavailable", "off", 503))
    res = client.post("/v1/speak", json={"text": "Hi"}, headers=auth)
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "tts_unavailable"
    assert client.get("/v1/voices", headers=auth).status_code == 503


def test_rejects_empty_and_long_text():
    client, auth = make()
    assert client.post("/v1/speak", json={"text": ""}, headers=auth).status_code == 422
    assert client.post("/v1/speak", json={"text": "a" * 2001}, headers=auth).status_code == 422
