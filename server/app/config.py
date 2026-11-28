"""Settings from the environment or server/.env (names in .env.example)."""

from __future__ import annotations

import logging
import secrets
from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

log = logging.getLogger(__name__)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Where Claude runs: "anthropic" (the Claude API) or "bedrock" (Amazon Bedrock).
    ai_provider: Literal["anthropic", "bedrock"] = "anthropic"
    # Claude API: leave the key empty to let the SDK find credentials itself (ANTHROPIC_API_KEY
    # in the process environment, or an `ant auth login` profile).
    anthropic_api_key: str | None = None
    # Bedrock: the standard AWS credential chain (env vars, ~/.aws, instance role); a region is
    # required. AWS_PROFILE picks a named profile.
    aws_region: str | None = None
    aws_profile: str | None = None
    # Or an IAM access key pair straight from .env (takes precedence over the profile).
    aws_access_key_id: str | None = None
    aws_secret_access_key: str | None = None
    # Which Bedrock endpoint: "invoke" (bedrock-runtime InvokeModel; takes inference-profile ids
    # such as eu.anthropic.claude-haiku-4-5-20251001-v1:0, works in every region) or "mantle"
    # (the Messages-API endpoint; only some models and regions).
    bedrock_api: Literal["invoke", "mantle"] = "invoke"
    # A bare id like claude-haiku-5-5 gets Bedrock's "anthropic." prefix automatically.
    ai_model: str = "claude-opus-5-5"
    # Thinking can't be turned off on Claude Opus 5.5; effort is the latency lever. Left out for
    # models that reject it (Haiku 4.5, Sonnet 4.5).
    ai_effort: str = "low"
    # Server-side refusal fallbacks (beta, Claude API only; Haiku has none). Ignored elsewhere.
    ai_fallbacks: bool = True
    ai_timeout_s: float = 30.0

    # Speech-to-text (Deepgram live streaming). nova-2 is tried if the model refuses a language.
    deepgram_api_key: str | None = None
    stt_model: str = "nova-3"
    stt_max_seconds: float = 30.0

    # Text-to-speech (ElevenLabs). Without a key Cue speaks with Windows voices.
    elevenlabs_api_key: str | None = None
    # The default voice; empty = the first voice on the account.
    elevenlabs_voice_id: str = ""
    # eleven_flash_v2_5: lowest latency, 32 languages, half the credits per character.
    tts_model: str = "eleven_flash_v2_5"

    # Device tokens are HMAC-signed with this. Without one, a random secret is used and every
    # device re-registers after a restart (Electron does that on its own after a 401).
    token_secret: str = ""

    rate_limit_per_min: int = 20
    max_body_bytes: int = 8_000_000

    def model_id(self) -> str:
        if self.ai_provider == "bedrock" and self.ai_model.startswith("claude-"):
            return f"anthropic.{self.ai_model}"
        return self.ai_model

    def effort(self) -> str | None:
        if not self.ai_effort or any(m in self.ai_model for m in ("haiku-4-5", "sonnet-4-5")):
            return None
        return self.ai_effort

    def use_fallbacks(self) -> bool:
        return self.ai_fallbacks and self.ai_provider == "anthropic" and "haiku" not in self.ai_model

    def resolved_token_secret(self) -> str:
        if not self.token_secret:
            log.warning("TOKEN_SECRET is not set; using a random one (tokens reset on restart)")
            self.token_secret = secrets.token_urlsafe(32)
        return self.token_secret


@lru_cache
def get_settings() -> Settings:
    return Settings()
