"""The only file that knows the AI provider: Claude through the Anthropic SDK, on the Claude API
or on Amazon Bedrock (AI_PROVIDER)."""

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
    # Token counts as the provider reported them: input_tokens, output_tokens (evals log these).
    usage: dict | None = None


@lru_cache
def _client(
    provider: str,
    bedrock_api: str,
    api_key: str | None,
    region: str | None,
    profile: str | None,
    access_key: str | None,
    secret_key: str | None,
    timeout: float,
):
    # One retry on 429 / 5xx / connection errors; the user is waiting.
    if provider == "bedrock":
        if not region:
            raise AiError("upstream_config", "AWS_REGION is required for Bedrock")
        cls = anthropic.AsyncAnthropicBedrockMantle if bedrock_api == "mantle" else anthropic.AsyncAnthropicBedrock
        if access_key and secret_key:
            return cls(aws_region=region, aws_access_key=access_key, aws_secret_key=secret_key, timeout=timeout, max_retries=1)
        return cls(aws_region=region, aws_profile=profile or None, timeout=timeout, max_retries=1)
    if api_key:
        return anthropic.AsyncAnthropic(api_key=api_key, timeout=timeout, max_retries=1)
    return anthropic.AsyncAnthropic(timeout=timeout, max_retries=1)


def output_config(settings: Settings, schema: dict = MODEL_SCHEMA) -> dict:
    config: dict = {"format": {"type": "json_schema", "schema": schema}}
    if settings.effort():
        config["effort"] = settings.effort()
    return config


async def complete(
    system: str, messages: list[dict], settings: Settings, schema: dict = MODEL_SCHEMA
) -> AsyncIterator[Delta | Done]:
    """Streams the JSON answer: Delta chunks of raw text, then one Done with all of it."""
    client = _client(
        settings.ai_provider,
        settings.bedrock_api,
        settings.anthropic_api_key or None,
        settings.aws_region,
        settings.aws_profile,
        settings.aws_access_key_id,
        settings.aws_secret_access_key,
        settings.ai_timeout_s,
    )
    if settings.use_fallbacks():
        stream_fn, extra = client.beta.messages.stream, {"betas": [FALLBACK_BETA], "fallbacks": "default"}
    else:
        stream_fn, extra = client.messages.stream, {}
    try:
        async with stream_fn(
            model=settings.model_id(),
            max_tokens=8000,
            system=system,
            messages=messages,
            output_config=output_config(settings, schema),
            **extra,
        ) as stream:
            async for event in stream:
                if event.type == "content_block_delta" and event.delta.type == "text_delta":
                    yield Delta(event.delta.text)
            final = await stream.get_final_message()
    except anthropic.AuthenticationError as exc:
        log.error("%s rejected the credentials", settings.ai_provider)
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
    u = getattr(final, "usage", None)
    usage = {"input_tokens": getattr(u, "input_tokens", 0) or 0, "output_tokens": getattr(u, "output_tokens", 0) or 0} if u else None
    yield Done(text=text, refused=refused, usage=usage)
