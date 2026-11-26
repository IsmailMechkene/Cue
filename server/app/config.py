"""Settings from the environment or server/.env (names in .env.example)."""

from __future__ import annotations

import logging
import secrets
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

log = logging.getLogger(__name__)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Claude. Leave the key empty to let the SDK find credentials itself (ANTHROPIC_API_KEY in
    # the process environment, or an `ant auth login` profile).
    anthropic_api_key: str | None = None
    ai_model: str = "claude-opus-5-5"
    # Thinking can't be turned off on Claude Opus 5.5; effort is the latency lever.
    ai_effort: str = "low"
    # Server-side refusal fallbacks (beta). Turn off for a model or platform without them.
    ai_fallbacks: bool = True
    ai_timeout_s: float = 30.0

    # Device tokens are HMAC-signed with this. Without one, a random secret is used and every
    # device re-registers after a restart (Electron does that on its own after a 401).
    token_secret: str = ""

    rate_limit_per_min: int = 20
    max_body_bytes: int = 8_000_000

    def resolved_token_secret(self) -> str:
        if not self.token_secret:
            log.warning("TOKEN_SECRET is not set; using a random one (tokens reset on restart)")
            self.token_secret = secrets.token_urlsafe(32)
        return self.token_secret


@lru_cache
def get_settings() -> Settings:
    return Settings()
