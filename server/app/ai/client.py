"""The only file that knows the AI provider: Claude through the Anthropic SDK."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass
from functools import lru_cache

import anthropic

from ..config import Settings
from .schema import MODEL_SCHEMA

log = logging.getLogger(__name__)

FALLBACK_BETA = "server-side-fallback-2026-07-01"


class AiError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class Delta:
    text: str


@dataclass
class Done:
    text: str
    refused: bool


@lru_cache
def _client(api_key: str | None, timeout: float) -> anthropic.AsyncAnthropic:
    # One retry on 429 / 5xx / connection errors; the user is waiting.
    if api_key:
        return anthropic.AsyncAnthropic(api_key=api_key, timeout=timeout, max_retries=1)
    return anthropic.AsyncAnthropic(timeout=timeout, max_retries=1)


async def complete(system: str, messages: list[dict], settings: Settings) -> AsyncIterator[Delta | Done]:
    """Streams the JSON answer: Delta chunks of raw text, then one Done with all of it."""
    client = _client(settings.anthropic_api_key or None, settings.ai_timeout_s)
    extra: dict = {}
    if settings.ai_fallbacks:
        extra = {"betas": [FALLBACK_BETA], "fallbacks": "default"}
    try:
        async with client.beta.messages.stream(
            model=settings.ai_model,
            max_tokens=8000,
            system=system,
            messages=messages,
            output_config={
                "effort": settings.ai_effort,
                "format": {"type": "json_schema", "schema": MODEL_SCHEMA},
            },
            **extra,
        ) as stream:
            async for event in stream:
                if event.type == "content_block_delta" and event.delta.type == "text_delta":
                    yield Delta(event.delta.text)
            final = await stream.get_final_message()
    except anthropic.AuthenticationError as exc:
        log.error("Anthropic rejected the API key")
        raise AiError("upstream_auth", "the server's AI credentials were rejected") from exc
    except anthropic.RateLimitError as exc:
        raise AiError("upstream_busy", "the AI service is busy, try again in a moment") from exc
    except anthropic.BadRequestError as exc:
        log.error("bad request to Anthropic: %s (request %s)", exc.message, getattr(exc, "request_id", None))
        raise AiError("upstream_rejected", "the AI service rejected the request") from exc
    except anthropic.APIStatusError as exc:
        log.error("Anthropic error %s (request %s)", exc.status_code, getattr(exc, "request_id", None))
        raise AiError("upstream_error", f"the AI service failed ({exc.status_code})") from exc
    except anthropic.APIConnectionError as exc:  # includes timeouts
        raise AiError("upstream_unreachable", "couldn't reach the AI service") from exc

    text = "".join(b.text for b in final.content if b.type == "text")
    refused = final.stop_reason == "refusal"
    if refused:
        category = getattr(final.stop_details, "category", None) if final.stop_details else None
        log.info("model declined (category %s)", category)
    yield Done(text=text, refused=refused)
