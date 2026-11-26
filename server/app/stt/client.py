"""The only file that knows the speech-to-text provider: Deepgram's live streaming API.

One session per talk-key press: open(language) → send(PCM16 16 kHz mono chunks) → finish() →
updates() yields the full text so far until Deepgram has flushed and closed.
"""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from typing import Protocol
from urllib.parse import urlencode

log = logging.getLogger(__name__)

DEEPGRAM_URL = "wss://api.deepgram.com/v1/listen"
FALLBACK_MODEL = "nova-2"  # covers languages the newest model may not


class SttError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


class Transcript:
    """Committed (is_final) segments plus the current interim one. Pure, so it's unit-tested."""

    def __init__(self) -> None:
        self.finals: list[str] = []
        self.interim = ""

    def feed(self, msg: dict) -> str | None:
        """Takes one provider message; returns the full text so far, or None if nothing changed."""
        if msg.get("type") != "Results":
            return None
        alts = (msg.get("channel") or {}).get("alternatives") or [{}]
        text = (alts[0].get("transcript") or "").strip()
        if msg.get("is_final"):
            if text:
                self.finals.append(text)
            self.interim = ""
        else:
            self.interim = text
        return self.text

    @property
    def text(self) -> str:
        return " ".join([*self.finals, self.interim]).strip()

    @property
    def final_text(self) -> str:
        return " ".join(self.finals).strip() or self.interim


class Session(Protocol):
    transcript: Transcript

    async def open(self, language: str) -> None: ...
    async def send(self, chunk: bytes) -> None: ...
    async def finish(self) -> None: ...
    def updates(self) -> AsyncIterator[str]: ...
    async def close(self) -> None: ...


class DeepgramSTT:
    def __init__(self, api_key: str, model: str = "nova-3") -> None:
        self.api_key = api_key
        self.model = model
        self.transcript = Transcript()
        self.ws = None

    def url(self, model: str, language: str) -> str:
        params = {
            "model": model,
            "language": language or "en",
            "encoding": "linear16",
            "sample_rate": 16000,
            "channels": 1,
            "interim_results": "true",
            "punctuate": "true",
            "smart_format": "true",
        }
        return f"{DEEPGRAM_URL}?{urlencode(params)}"

    async def open(self, language: str) -> None:
        from websockets.asyncio.client import connect
        from websockets.exceptions import InvalidStatus

        if not self.api_key:
            raise SttError("stt_unconfigured", "speech-to-text isn't set up on the server")
        headers = {"Authorization": f"Token {self.api_key}"}
        models = [self.model] if self.model == FALLBACK_MODEL else [self.model, FALLBACK_MODEL]
        for model in models:
            try:
                self.ws = await connect(self.url(model, language), additional_headers=headers, open_timeout=5)
                return
            except InvalidStatus as exc:
                status = exc.response.status_code
                if status in (401, 403):
                    log.error("Deepgram rejected the API key")
                    raise SttError("stt_auth", "the server's speech-to-text key was rejected") from exc
                if status == 400 and model != models[-1]:
                    log.info("Deepgram refused %s for %s; trying %s", model, language, models[-1])
                    continue
                raise SttError("stt_error", f"speech-to-text refused the stream ({status})") from exc
            except (OSError, TimeoutError) as exc:
                raise SttError("stt_unreachable", "couldn't reach speech-to-text") from exc

    async def send(self, chunk: bytes) -> None:
        if self.ws is not None:
            await self.ws.send(chunk)

    async def finish(self) -> None:
        """Asks Deepgram to flush what it has and close the stream."""
        if self.ws is not None:
            await self.ws.send(json.dumps({"type": "CloseStream"}))

    async def updates(self) -> AsyncIterator[str]:
        from websockets.exceptions import ConnectionClosed

        if self.ws is None:
            return
        try:
            async for raw in self.ws:
                if isinstance(raw, bytes):
                    continue
                try:
                    msg = json.loads(raw)
                except ValueError:
                    continue
                text = self.transcript.feed(msg)
                if text is not None:
                    yield text
        except ConnectionClosed:
            pass

    async def close(self) -> None:
        if self.ws is not None:
            await self.ws.close()
