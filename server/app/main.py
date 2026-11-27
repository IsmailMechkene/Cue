"""FastAPI app. Run: uvicorn app.main:app --port 8000 (from server/)."""

from __future__ import annotations

import logging
import time

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import auth
from .config import get_settings
from .routes import ask, health, refine, speak, transcribe

log = logging.getLogger("cue_server")


def create_app() -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    # httpx logs every outgoing URL (query strings included); keep only its warnings.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    app = FastAPI(title="Cue server", docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def guard_and_log(request: Request, call_next):
        # Method, path, status and latency only: never bodies, tokens or query strings.
        started = time.perf_counter()
        settings = app.dependency_overrides.get(get_settings, get_settings)()
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > settings.max_body_bytes:
            response = JSONResponse({"detail": "request too large"}, status_code=413)
        else:
            response = await call_next(request)
        log.info(
            "%s %s %d %.0f ms",
            request.method,
            request.url.path,
            response.status_code,
            (time.perf_counter() - started) * 1000,
        )
        return response

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(ask.router)
    app.include_router(refine.router)
    app.include_router(transcribe.router)
    app.include_router(speak.router)
    return app


app = create_app()
