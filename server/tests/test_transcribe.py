import asyncio

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from app.routes.transcribe import get_stt
from app.stt.client import SttError, Transcript


class FakeSTT:
    """Echoes each audio chunk back as an interim word, commits on finish."""

    instances: list["FakeSTT"] = []

    def __init__(self, fail: SttError | None = None):
        self.fail = fail
        self.transcript = Transcript()
        self.chunks: list[bytes] = []
        self.language = None
        self.queue: asyncio.Queue = asyncio.Queue()
        self.closed = False
        FakeSTT.instances.append(self)

    async def open(self, language):
        if self.fail:
            raise self.fail
        self.language = language

    async def send(self, chunk):
        self.chunks.append(chunk)
        await self.queue.put({"type": "Results", "is_final": False, "channel": {"alternatives": [{"transcript": f"word{len(self.chunks)}"}]}})

    async def finish(self):
        await self.queue.put({"type": "Results", "is_final": True, "channel": {"alternatives": [{"transcript": "How do I export this?"}]}})
        await self.queue.put(None)

    async def updates(self):
        while (msg := await self.queue.get()) is not None:
            text = self.transcript.feed(msg)
            if text is not None:
                yield text

    async def close(self):
        self.closed = True


def make(fail=None, **settings):
    FakeSTT.instances.clear()
    app = create_app()
    s = Settings(token_secret="t", **settings)
    app.dependency_overrides[get_settings] = lambda: s
    app.dependency_overrides[get_stt] = lambda: (lambda: FakeSTT(fail))
    client = TestClient(app)
    token = client.post("/v1/device", json={}).json()["token"]
    return client, token


def test_streams_partials_then_one_final():
    client, token = make()
    with client.websocket_connect(f"/v1/transcribe?token={token}") as ws:
        ws.send_json({"type": "start", "language": "en-GB"})
        ws.send_bytes(b"\x00" * 3200)
        assert ws.receive_json() == {"partial": "word1"}
        ws.send_bytes(b"\x00" * 3200)
        assert ws.receive_json() == {"partial": "word2"}
        ws.send_json({"type": "stop"})
        msgs = [ws.receive_json(), ws.receive_json()]
    assert msgs == [{"partial": "How do I export this?"}, {"final": "How do I export this?"}]
    stt = FakeSTT.instances[0]
    assert stt.language == "en-GB" and len(stt.chunks) == 2 and stt.closed


def test_bad_token_and_missing_start():
    client, token = make()
    with client.websocket_connect("/v1/transcribe?token=nope") as ws:
        assert ws.receive_json()["error"]["code"] == "unauthorized"
    with client.websocket_connect(f"/v1/transcribe?token={token}") as ws:
        ws.send_json({"type": "hello"})
        assert ws.receive_json()["error"]["code"] == "bad_request"


def test_provider_errors_reach_the_client():
    client, token = make(fail=SttError("stt_unconfigured", "not set up"))
    with client.websocket_connect(f"/v1/transcribe?token={token}") as ws:
        ws.send_json({"type": "start", "language": "en"})
        assert ws.receive_json() == {"error": {"code": "stt_unconfigured", "message": "not set up"}}


def test_time_cap_ends_the_take():
    client, token = make(stt_max_seconds=0.2)
    with client.websocket_connect(f"/v1/transcribe?token={token}") as ws:
        ws.send_json({"type": "start", "language": "en"})
        msgs = [ws.receive_json(), ws.receive_json()]
    assert msgs[-1] == {"final": "How do I export this?"}


@pytest.mark.parametrize(
    ("msgs", "text", "final"),
    [
        ([("how do", False), ("how do I", False)], "how do I", "how do I"),
        ([("how do I", True), ("export", False)], "how do I export", "how do I"),
        ([("how do I", True), ("export this", True)], "how do I export this", "how do I export this"),
        ([("", True)], "", ""),
    ],
)
def test_transcript(msgs, text, final):
    t = Transcript()
    for m, is_final in msgs:
        t.feed({"type": "Results", "is_final": is_final, "channel": {"alternatives": [{"transcript": m}]}})
    assert t.text == text and t.final_text == final
    assert t.feed({"type": "Metadata"}) is None


def test_deepgram_url_and_missing_key():
    from app.stt.client import DeepgramSTT

    url = DeepgramSTT("k").url("nova-3", "fr-FR")
    for part in ("model=nova-3", "language=fr-FR", "encoding=linear16", "sample_rate=16000", "interim_results=true"):
        assert part in url
    with pytest.raises(SttError) as err:
        asyncio.run(DeepgramSTT("").open("en"))
    assert err.value.code == "stt_unconfigured"
