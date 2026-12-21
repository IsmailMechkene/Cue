"""POST /v1/speak → raw PCM16 24 kHz mono, streamed; GET /v1/voices → the voices to offer (docs/03-contracts/protocol.md)."""

from __future__ import annotations

from collections.abc import Callable

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from ..auth import require_device
from ..config import Settings, get_settings
from ..tts.client import MAX_CHARS, SAMPLE_RATE, VOICE_RE, ElevenLabsTTS, TtsError, language_code

router = APIRouter()


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    # An ElevenLabs voice id from GET /v1/voices; empty or unknown picks the default voice.
    voice: str = ""
    language: str = "en-US"
    # Settings → Speaking speed. ElevenLabs takes 0.7–1.2; outside that it's clamped.
    speed: float = Field(1.0, ge=0.5, le=2.0)


def get_tts(settings: Settings = Depends(get_settings)) -> Callable[[], ElevenLabsTTS]:
    return lambda: ElevenLabsTTS(settings.elevenlabs_api_key or "", settings.tts_model)


def _error(code: str, message: str, status: int) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


async def _default_voice(tts: ElevenLabsTTS, settings: Settings) -> str | None:
    """ELEVENLABS_VOICE_ID when it's one of the usable voices, else the first of them."""
    ids = [v.id for v in await tts.list_voices()]
    if settings.elevenlabs_voice_id in ids:
        return settings.elevenlabs_voice_id
    return ids[0] if ids else None


@router.get("/v1/voices")
async def voices(
    _device: str = Depends(require_device),
    make_tts: Callable[[], ElevenLabsTTS] = Depends(get_tts),
    settings: Settings = Depends(get_settings),
):
    tts = make_tts()
    try:
        listed = await tts.list_voices()
        default = await _default_voice(tts, settings)
    except TtsError as exc:
        return _error(exc.code, exc.message, exc.status)
    # The default goes first: Settings shows it as "(default)".
    listed = sorted(listed, key=lambda v: v.id != default)
    return {"voices": [{"id": v.id, "name": v.name, "tone": v.tone} for v in listed], "default": default or ""}


@router.post("/v1/speak")
async def speak(
    req: SpeakRequest,
    _device: str = Depends(require_device),
    make_tts: Callable[[], ElevenLabsTTS] = Depends(get_tts),
    settings: Settings = Depends(get_settings),
):
    if language_code(req.language) is None:
        return _error("no_voice", f"no natural voice for {req.language}", 404)
    tts = make_tts()
    try:
        voice = req.voice if VOICE_RE.match(req.voice) else await _default_voice(tts, settings)
    except TtsError as exc:
        return _error(exc.code, exc.message, exc.status)
    if voice is None:
        return _error("tts_unavailable", "the server's ElevenLabs account has no voices", 503)

    chunks = tts.speak(req.text, voice, req.language, req.speed)
    # Pull the first chunk before answering, so provider errors become a proper status code
    # (Electron then falls back to a Windows voice) instead of a broken 200 stream.
    try:
        first = await anext(chunks)
    except StopAsyncIteration:
        return _error("upstream_error", "the speech service sent no audio", 502)
    except TtsError as exc:
        return _error(exc.code, exc.message, exc.status)

    async def body():
        yield first
        try:
            async for chunk in chunks:
                yield chunk
        except TtsError:
            return  # the client keeps what it got

    return StreamingResponse(
        body(),
        media_type=f"audio/L16;rate={SAMPLE_RATE};channels=1",
        headers={"cache-control": "no-store", "x-cue-voice": voice, "x-cue-sample-rate": str(SAMPLE_RATE)},
    )
