"""In-memory token bucket per device. One server instance only; swap for Redis to scale out."""

from __future__ import annotations

import math
import threading
import time

from fastapi import Depends, HTTPException

from .auth import require_device
from .config import Settings, get_settings


class TokenBuckets:
    def __init__(self, per_minute: int, clock=time.monotonic) -> None:
        self.capacity = max(1, per_minute)
        self.rate = self.capacity / 60.0  # tokens per second
        self.clock = clock
        self._state: dict[str, tuple[float, float]] = {}  # device → (tokens, last refill)
        self._lock = threading.Lock()

    def take(self, key: str) -> float:
        """Takes one token. Returns 0 on success, else the seconds until one is free."""
        now = self.clock()
        with self._lock:
            tokens, last = self._state.get(key, (float(self.capacity), now))
            tokens = min(self.capacity, tokens + (now - last) * self.rate)
            if tokens >= 1:
                self._state[key] = (tokens - 1, now)
                return 0.0
            self._state[key] = (tokens, now)
            return (1 - tokens) / self.rate


_buckets: TokenBuckets | None = None


def buckets(settings: Settings) -> TokenBuckets:
    global _buckets
    if _buckets is None or _buckets.capacity != max(1, settings.rate_limit_per_min):
        _buckets = TokenBuckets(settings.rate_limit_per_min)
    return _buckets


def limit(device: str = Depends(require_device), settings: Settings = Depends(get_settings)) -> str:
    wait = buckets(settings).take(device)
    if wait > 0:
        raise HTTPException(
            status_code=429,
            detail="too many requests",
            headers={"Retry-After": str(max(1, math.ceil(wait)))},
        )
    return device
