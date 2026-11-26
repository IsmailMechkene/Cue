"""POST /v1/refine: a close-up around a guessed point → where exactly the control is."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from ..ai import client as ai
from ..ai.parse import refine_answer
from ..ai.prompts import REFINE_SYSTEM, build_refine_messages
from ..ai.schema import REFINE_SCHEMA, RefineAnswer, RefineRequest
from ..config import Settings, get_settings
from ..ratelimit import limit

router = APIRouter()


@router.post("/v1/refine")
async def refine(req: RefineRequest, _device: str = Depends(limit), settings: Settings = Depends(get_settings)):
    try:
        async for item in ai.complete(REFINE_SYSTEM, build_refine_messages(req), settings, REFINE_SCHEMA):
            if isinstance(item, ai.Done):
                answer = RefineAnswer() if item.refused else refine_answer(item.text, req)
                return answer.model_dump()
    except ai.AiError as exc:
        return JSONResponse({"error": {"code": exc.code, "message": exc.message}}, status_code=502)
    return RefineAnswer().model_dump()
