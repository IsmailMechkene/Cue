"""The only file that knows the text-to-speech provider: ElevenLabs over REST.

speak(text, voice, language, speed) yields raw PCM16 (24 kHz mono, little-endian) as ElevenLabs
streams it. list_voices() returns the voices on the server's ElevenLabs account (My Voices), so
nothing here hard-codes voice ids: ElevenLabs retires its default voices on 2026-12-31 and newer
accounts never had them. Voice Library voices (category "professional") need a paid plan through
the API (402 paid_plan_required), so they're left out of the list.
"""

from __future__ import annotations

import logging
import re
import time
from collections.abc import AsyncIterator
from dataclasses import dataclass

import httpx

log = logging.getLogger(__name__)

API_URL = "https://api.elevenlabs.io"
# Cue's answers are a sentence or two; this keeps a runaway request cheap.
MAX_CHARS = 2000
VOICE_RE = re.compile(r"^[A-Za-z0-9]{20}$")
SAMPLE_RATE = 24000
# ElevenLabs accepts speeds between these; Cue's Slower / Faster (0.85 / 1.2) fit inside.
MIN_SPEED, MAX_SPEED = 0.7, 1.2
# Languages eleven_flash_v2_5 speaks (ISO 639-1). Others get 404 no_voice → a Windows voice.
LANGUAGES = {
    "ar", "bg", "cs", "da", "de", "el", "en", "es", "fi", "fil", "fr", "hi", "hr", "hu", "id", "it",
    "ja", "ko", "ms", "nl", "no", "pl", "pt", "ro", "ru", "sk", "sv", "ta", "tr", "uk", "vi", "zh",
}
VOICES_TTL_S = 600
# Library voices answer 402 on the free plan; these categories speak on every plan.
FREE_CATEGORIES = {"premade", "cloned", "generated"}


class TtsError(Exception):
    def __init__(self, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


@dataclass(frozen=True)
class Voice:
    id: str
    name: str
    # A few words on how it sounds, from the voice's labels ("warm, British").
    tone: str


def language_code(language: str) -> str | None:
    """BCP 47 → the ISO 639-1 code ElevenLabs takes, or None when it can't speak the language."""
    code = language.split("-")[0].lower()
    return code if code in LANGUAGES else None


def _name_and_tone(raw: str, labels: dict | None) -> tuple[str, str]:
    """"Roger - Laid-Back, Casual, Resonant" → ("Roger", "laid-back, casual"). Names without a
    description get one from the labels ("classy, american")."""
    name, _, desc = raw.partition(" - ")
    words = [w.strip().lower() for w in desc.split(",") if w.strip()]
    if not words:
        labels = labels or {}
        words = [labels[k].replace("_", " ") for k in ("descriptive", "accent") if isinstance(labels.get(k), str) and labels[k]]
    return name.strip() or raw, ", ".join(words[:2])


def _error(res: httpx.Response, body: str) -> TtsError:
    log.error("elevenlabs %s %s: %s", res.request.url.path, res.status_code, body)
    if "paid_plan_required" in body:
        return TtsError("no_voice", "that voice needs a paid ElevenLabs plan", 404)
    if "quota_exceeded" in body:
        return TtsError("upstream_quota", "the speech service's monthly free quota is used up", 429)
    if res.status_code in (401, 403):
        return TtsError("upstream_auth", "the server's speech credentials were rejected")
    if res.status_code == 404:
        return TtsError("no_voice", "that voice isn't on the server's ElevenLabs account", 404)
    if res.status_code == 429:
        return TtsError("upstream_busy", "the speech service is busy", 429)
    return TtsError("upstream_error", f"the speech service failed ({res.status_code})")


_voices_cache: tuple[float, str, list[Voice]] | None = None


class ElevenLabsTTS:
    def __init__(self, api_key: str, model: str = "eleven_flash_v2_5", timeout_s: float = 15.0) -> None:
        self.api_key = api_key
        self.model = model
        self.timeout_s = timeout_s

    def _headers(self) -> dict[str, str]:
        if not self.api_key:
            raise TtsError("tts_unavailable", "speech is off on this server (no ELEVENLABS_API_KEY)", 503)
        return {"xi-api-key": self.api_key}

    async def list_voices(self) -> list[Voice]:
        """The account's voices, cached for a few minutes."""
        global _voices_cache
        headers = self._headers()
        if _voices_cache and _voices_cache[1] == self.api_key and time.monotonic() - _voices_cache[0] < VOICES_TTL_S:
            return _voices_cache[2]
        async with httpx.AsyncClient(base_url=API_URL, timeout=self.timeout_s) as client:
            try:
                res = await client.get("/v2/voices", params={"page_size": 100}, headers=headers)
            except httpx.HTTPError as exc:
                raise TtsError("upstream_unreachable", "couldn't reach the speech service") from exc
        if res.status_code != 200:
            raise _error(res, res.text[:300])
        voices = [
            Voice(v["voice_id"], *_name_and_tone(v.get("name") or v["voice_id"], v.get("labels")))
            for v in res.json().get("voices", [])
            if isinstance(v.get("voice_id"), str) and VOICE_RE.match(v["voice_id"]) and v.get("category") in FREE_CATEGORIES
        ]
        _voices_cache = (time.monotonic(), self.api_key, voices)
        return voices

    async def speak(self, text: str, voice: str, language: str, speed: float = 1.0) -> AsyncIterator[bytes]:
        headers = {**self._headers(), "content-type": "application/json"}
        body: dict = {
            "text": text,
            "model_id": self.model,
            "voice_settings": {"speed": round(min(max(speed, MIN_SPEED), MAX_SPEED), 2)},
        }
        if code := language_code(language):
            body["language_code"] = code
        params = {"output_format": f"pcm_{SAMPLE_RATE}"}
        async with httpx.AsyncClient(base_url=API_URL, timeout=self.timeout_s) as client:
            try:
                async with client.stream(
                    "POST", f"/v1/text-to-speech/{voice}/stream", params=params, headers=headers, json=body
                ) as res:
                    if res.status_code != 200:
                        raise _error(res, (await res.aread())[:300].decode("utf-8", "replace"))
                    async for chunk in res.aiter_bytes():
                        if chunk:
                            yield chunk
            except httpx.HTTPError as exc:
                raise TtsError("upstream_unreachable", "couldn't reach the speech service") from exc
