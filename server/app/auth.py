"""Device tokens: `<device id>.<issued at>.<HMAC>`, signed with TOKEN_SECRET.

No accounts yet: a token only says "this install registered", which is enough to rate-limit
per device and to keep anonymous traffic off the AI key.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import time
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from .config import Settings, get_settings

router = APIRouter()


class DeviceRequest(BaseModel):
    app_version: str = Field(default="", max_length=40)
    platform: str = Field(default="", max_length=20)


class DeviceResponse(BaseModel):
    token: str


def _sign(payload: str, secret: str) -> str:
    mac = hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(mac).rstrip(b"=").decode()


def issue(secret: str, device_id: str | None = None, now: float | None = None) -> str:
    payload = f"{device_id or uuid.uuid4().hex}.{int(now if now is not None else time.time())}"
    return f"{payload}.{_sign(payload, secret)}"


def verify(token: str, secret: str) -> str | None:
    """Returns the device id, or None if the token is malformed or forged."""
    parts = token.split(".")
    if len(parts) != 3 or not all(parts):
        return None
    payload = f"{parts[0]}.{parts[1]}"
    if not hmac.compare_digest(_sign(payload, secret), parts[2]):
        return None
    return parts[0]


@router.post("/v1/device", response_model=DeviceResponse)
def register(_: DeviceRequest, settings: Settings = Depends(get_settings)) -> DeviceResponse:
    return DeviceResponse(token=issue(settings.resolved_token_secret()))


def require_device(request: Request, settings: Settings = Depends(get_settings)) -> str:
    header = request.headers.get("authorization", "")
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""
    device = verify(token, settings.resolved_token_secret()) if token else None
    if device is None:
        raise HTTPException(status_code=401, detail="device token missing or invalid")
    return device
