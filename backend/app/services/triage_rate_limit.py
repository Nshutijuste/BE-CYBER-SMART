"""Sliding-window & concurrent-stream rate limiter for AI chatbot / triage endpoints.

Defends local Ollama CPU/GPU resources against DoS / prompt-flooding attacks by enforcing:
  1. Per-client sliding-window request cap (default: 15 requests / 10 minutes).
  2. Per-client concurrent SSE stream cap (default: 2 simultaneous streams).
"""

from __future__ import annotations

import math
import threading
import time
from collections import deque
from collections.abc import Iterator

from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class TriageRateLimiter:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = {}
        self._active_streams: dict[str, int] = {}

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
            self._active_streams.clear()

    def client_key(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        if forwarded:
            return forwarded[:64]
        if request.client and request.client.host:
            return request.client.host[:64]
        return "unknown"

    def enforce_request_limit(
        self,
        key: str,
        *,
        max_requests: int | None = None,
        window_seconds: int | None = None,
    ) -> None:
        cfg = get_settings()
        limit = max_requests if max_requests is not None else cfg.triage_rate_limit_requests
        window = (
            window_seconds if window_seconds is not None else cfg.triage_rate_limit_window_seconds
        )
        now = time.monotonic()
        cutoff = now - window

        with self._lock:
            bucket = self._hits.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                retry_after = max(1, math.ceil(window - (now - bucket[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Too many chatbot requests. Please wait {retry_after} seconds before asking again."
                    ),
                    headers={"Retry-After": str(retry_after)},
                )

            bucket.append(now)

    def acquire_stream_slot(self, key: str, *, max_concurrent: int | None = None) -> None:
        cfg = get_settings()
        cap = max_concurrent if max_concurrent is not None else cfg.triage_max_concurrent_streams
        with self._lock:
            current = self._active_streams.get(key, 0)
            if current >= cap:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many simultaneous chat streams open. Wait for a response to finish.",
                    headers={"Retry-After": "10"},
                )
            self._active_streams[key] = current + 1

    def release_stream_slot(self, key: str) -> None:
        with self._lock:
            current = self._active_streams.get(key, 0)
            if current <= 1:
                self._active_streams.pop(key, None)
            else:
                self._active_streams[key] = current - 1

    def wrap_stream(self, key: str, stream: Iterator[str]) -> Iterator[str]:
        try:
            yield from stream
        finally:
            self.release_stream_slot(key)


triage_rate_limiter = TriageRateLimiter()
