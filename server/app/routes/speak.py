"""POST /v1/speak: {text, voice?, language, speed?} → raw PCM16 24 kHz mono, streamed (docs/protocol.md)."""

from __future__ import annotations

from collections.abc import Callable

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from ..auth import require_device
from ..config import Settings, get_settings
from ..tts.client import MAX_CHARS, SAMPLE_RATE, DeepgramTTS, TtsError, pick_voice

router = APIRouter()


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    # An Aura-2 model id such as "aura-2-thalia-en"; empty or unknown picks the language's default.
    voice: str = ""
    language: str = "en-US"
    # Settings → Speaking speed. Voices that can't change speed speak at 1.
    speed: float = Field(1.0, ge=0.5, le=2.0)


def get_tts(settings: Settings = Depends(get_settings)) -> Callable[[], DeepgramTTS]:
    return lambda: DeepgramTTS(settings.deepgram_api_key or "")


def _error(code: str, message: str, status: int) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


@router.post("/v1/speak")
async def speak(
    req: SpeakRequest,
    _device: str = Depends(require_device),
    make_tts: Callable[[], DeepgramTTS] = Depends(get_tts),
):
    voice = pick_voice(req.voice, req.language)
    if voice is None:
        return _error("no_voice", f"no natural voice for {req.language}", 404)

    chunks = make_tts().speak(req.text, voice, req.speed)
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
