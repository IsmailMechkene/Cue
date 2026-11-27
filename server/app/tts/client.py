"""The only file that knows the text-to-speech provider: Deepgram Aura-2 over REST.

speak(text, voice, speed) yields raw PCM16 (24 kHz mono, little-endian) as Deepgram sends it.
Raw PCM streams: the first audio arrives in ~0.3 s, where MP3 comes back whole after ~1.5 s.
"""

from __future__ import annotations

import logging
import re
from collections.abc import AsyncIterator

import httpx

log = logging.getLogger(__name__)

DEEPGRAM_SPEAK_URL = "https://api.deepgram.com/v1/speak"
# Deepgram rejects longer input with 413; Cue's answers are a sentence or two.
MAX_CHARS = 2000
VOICE_RE = re.compile(r"^aura-2-[a-z]+-[a-z]{2}$")
SAMPLE_RATE = 24000
# Deepgram's speed parameter works for these voices only; others answer 400.
SPEED_LANGS = {"en", "es"}

# One natural voice per language when the user hasn't picked one. Keys are BCP 47 tags or their
# primary subtag; Arabic and other languages without an Aura-2 voice fall back to Windows voices.
DEFAULT_VOICES = {
    "en-GB": "aura-2-pandora-en",
    "en": "aura-2-thalia-en",
    "es": "aura-2-diana-es",
    "de": "aura-2-elara-de",
    "fr": "aura-2-agathe-fr",
    "nl": "aura-2-daphne-nl",
    "it": "aura-2-livia-it",
    "ja": "aura-2-izanami-ja",
}


class TtsError(Exception):
    def __init__(self, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def pick_voice(voice: str | None, language: str) -> str | None:
    """The voice to use: the requested one if valid, else the language's default, else None."""
    if voice and VOICE_RE.match(voice):
        return voice
    return DEFAULT_VOICES.get(language) or DEFAULT_VOICES.get(language.split("-")[0].lower())


class DeepgramTTS:
    def __init__(self, api_key: str, timeout_s: float = 15.0) -> None:
        self.api_key = api_key
        self.timeout_s = timeout_s

    async def speak(self, text: str, voice: str, speed: float = 1.0) -> AsyncIterator[bytes]:
        if not self.api_key:
            raise TtsError("tts_unavailable", "speech is off on this server (no DEEPGRAM_API_KEY)", 503)
        params = {"model": voice, "encoding": "linear16", "container": "none", "sample_rate": str(SAMPLE_RATE)}
        if abs(speed - 1.0) > 0.01 and voice.rsplit("-", 1)[-1] in SPEED_LANGS:
            params["speed"] = f"{speed:.2f}"
        headers = {"authorization": f"Token {self.api_key}", "content-type": "application/json"}
        async with httpx.AsyncClient(timeout=self.timeout_s) as client:
            try:
                async with client.stream("POST", DEEPGRAM_SPEAK_URL, params=params, headers=headers, json={"text": text}) as res:
                    if res.status_code != 200:
                        body = (await res.aread())[:300].decode("utf-8", "replace")
                        log.error("deepgram speak %s: %s", res.status_code, body)
                        if res.status_code in (401, 403):
                            raise TtsError("upstream_auth", "the server's speech credentials were rejected")
                        if res.status_code == 429:
                            raise TtsError("upstream_busy", "the speech service is busy", 429)
                        raise TtsError("upstream_error", f"the speech service failed ({res.status_code})")
                    async for chunk in res.aiter_bytes():
                        if chunk:
                            yield chunk
            except httpx.HTTPError as exc:
                raise TtsError("upstream_unreachable", "couldn't reach the speech service") from exc
