"""POST /v1/ask: question + snapshot → streamed `say`, then the final Answer."""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, StreamingResponse

from ..ai import client as ai
from ..ai.parse import SayStream, answer
from ..ai.prompts import SYSTEM_PROMPT, build_messages
from ..ai.schema import GUIDE_SCHEMA, MODEL_SCHEMA, Answer, AskRequest
from ..config import Settings, get_settings
from ..ratelimit import limit

router = APIRouter()
log = logging.getLogger(__name__)

REFUSED_SAY = "I can't help with that one."


def sse(event: str, data: dict) -> bytes:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n".encode("utf-8")


async def run(req: AskRequest, settings: Settings) -> AsyncIterator[tuple[str, dict]]:
    """Yields ("say", {text}) deltas, then exactly one ("answer", Answer) or ("error", {...})."""
    say = SayStream()
    try:
        schema = GUIDE_SCHEMA if req.guide is not None else MODEL_SCHEMA
        async for item in ai.complete(SYSTEM_PROMPT, build_messages(req), settings, schema):
            if isinstance(item, ai.Delta):
                text = say.feed(item.text)
                if text:
                    yield "say", {"text": text}
            elif item.refused:
                status = "ready" if req.guide is not None else None
                yield "answer", Answer(say=REFUSED_SAY, kind="info", guide_status=status).wire()
            else:
                yield "answer", answer(item.text, req).wire()
    except ai.AiError as exc:
        yield "error", {"code": exc.code, "message": exc.message}


@router.post("/v1/ask")
async def ask(
    req: AskRequest,
    request: Request,
    _device: str = Depends(limit),
    settings: Settings = Depends(get_settings),
):
    if "text/event-stream" not in request.headers.get("accept", ""):
        # Plain JSON for simple clients and curl.
        last: tuple[str, dict] = ("error", {"code": "server_error", "message": "no answer"})
        async for event, data in run(req, settings):
            if event != "say":
                last = (event, data)
        if last[0] == "error":
            return JSONResponse({"error": last[1]}, status_code=502)
        return JSONResponse(last[1])

    async def body() -> AsyncIterator[bytes]:
        async for event, data in run(req, settings):
            yield sse(event, data)

    return StreamingResponse(
        body(),
        media_type="text/event-stream",
        headers={"cache-control": "no-cache", "x-accel-buffering": "no"},
    )
