"""WS /v1/transcribe?token=…: PCM16 audio in, {partial} / {final} / {error} out (docs/03-contracts/protocol.md)."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import Callable

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect

from ..auth import verify
from ..config import Settings, get_settings
from ..stt.client import DeepgramSTT, Session, SttError

router = APIRouter()
log = logging.getLogger(__name__)

START_TIMEOUT_S = 5.0
FLUSH_TIMEOUT_S = 5.0  # after stop, how long to wait for the provider's last words


def get_stt(settings: Settings = Depends(get_settings)) -> Callable[[], Session]:
    return lambda: DeepgramSTT(settings.deepgram_api_key or "", settings.stt_model)


async def _error(ws: WebSocket, code: str, message: str) -> None:
    with contextlib.suppress(Exception):
        await ws.send_json({"error": {"code": code, "message": message}})
        await ws.close()


@router.websocket("/v1/transcribe")
async def transcribe(
    ws: WebSocket,
    token: str = Query(""),
    settings: Settings = Depends(get_settings),
    make_stt: Callable[[], Session] = Depends(get_stt),
) -> None:
    await ws.accept()
    if not token or verify(token, settings.resolved_token_secret()) is None:
        return await _error(ws, "unauthorized", "device token missing or invalid")

    try:
        start = await asyncio.wait_for(ws.receive_json(), START_TIMEOUT_S)
    except (TimeoutError, ValueError, WebSocketDisconnect):
        return await _error(ws, "bad_request", "expected {\"type\": \"start\"} first")
    if not isinstance(start, dict) or start.get("type") != "start":
        return await _error(ws, "bad_request", "expected {\"type\": \"start\"} first")

    stt = make_stt()
    try:
        await stt.open(str(start.get("language") or "en"))
    except SttError as exc:
        return await _error(ws, exc.code, exc.message)

    stopped = asyncio.Event()

    async def pump_audio() -> None:
        """Client → provider until {"type": "stop"}, a disconnect, or the time cap."""
        try:
            while True:
                msg = await ws.receive()
                if msg["type"] == "websocket.disconnect":
                    break
                if msg.get("bytes"):
                    await stt.send(msg["bytes"])
                elif msg.get("text") and '"stop"' in msg["text"]:
                    break
        finally:
            stopped.set()
            with contextlib.suppress(Exception):
                await stt.finish()

    async def pump_text() -> None:
        async for text in stt.updates():
            with contextlib.suppress(Exception):
                await ws.send_json({"partial": text})

    audio = asyncio.create_task(pump_audio())
    text = asyncio.create_task(pump_text())
    try:
        # The cap: talking longer than this ends the take as if the key was released.
        with contextlib.suppress(TimeoutError):
            await asyncio.wait_for(stopped.wait(), settings.stt_max_seconds)
        if not stopped.is_set():
            audio.cancel()
            with contextlib.suppress(Exception):
                await stt.finish()
        with contextlib.suppress(TimeoutError):
            await asyncio.wait_for(text, FLUSH_TIMEOUT_S)
        with contextlib.suppress(Exception):
            await ws.send_json({"final": stt.transcript.final_text})
            await ws.close()
    finally:
        for task in (audio, text):
            task.cancel()
        with contextlib.suppress(Exception):
            await stt.close()
