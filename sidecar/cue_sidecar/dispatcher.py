"""Maps method names to handlers. Never lets an exception escape into the read loop."""

from __future__ import annotations

import logging
from typing import Any, Callable

from pydantic import BaseModel, ValidationError

from .protocol import Request, SidecarError, error, result

log = logging.getLogger(__name__)

Handler = Callable[[Any], Any]


class Dispatcher:
    def __init__(self) -> None:
        self.handlers: dict[str, tuple[type[BaseModel], Handler]] = {}

    def add(self, name: str, params: type[BaseModel], fn: Handler) -> None:
        self.handlers[name] = (params, fn)

    def method(self, name: str, params: type[BaseModel]) -> Callable[[Handler], Handler]:
        def register(fn: Handler) -> Handler:
            self.add(name, params, fn)
            return fn

        return register

    def handle(self, msg: dict[str, Any]) -> dict[str, Any] | None:
        """Returns the reply for one request, or None if the message isn't a request."""
        try:
            req = Request.model_validate(msg)
        except ValidationError as exc:
            req_id = msg.get("id")
            if req_id is None:
                log.warning("ignoring message without id: %s", str(msg)[:200])
                return None
            return error(req_id, "bad_request", _first_error(exc))

        entry = self.handlers.get(req.method)
        if entry is None:
            return error(req.id, "unknown_method", f"unknown method {req.method!r}")
        params_model, fn = entry
        try:
            params = params_model.model_validate(req.params)
        except ValidationError as exc:
            return error(req.id, "bad_params", _first_error(exc))
        try:
            return result(req.id, fn(params))
        except SidecarError as exc:
            return error(req.id, exc.code, exc.message)
        except Exception as exc:  # noqa: BLE001 - one bad call must not stop the loop
            log.exception("%s failed", req.method)
            return error(req.id, "internal", f"{type(exc).__name__}: {exc}")


def _first_error(exc: ValidationError) -> str:
    first = exc.errors()[0]
    where = ".".join(str(p) for p in first.get("loc", ())) or "message"
    return f"{where}: {first.get('msg', 'invalid')}"
