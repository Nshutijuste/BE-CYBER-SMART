"""Lightweight HTTP client for local Ollama /api/chat (blocking and streaming)."""

import json
from collections.abc import Iterator
from typing import Any
from urllib.parse import urlsplit

import httpx


class OllamaError(RuntimeError):
    """Raised when Ollama is unconfigured, unreachable, times out, or returns an invalid payload."""


class OllamaClient:
    """Thin wrapper around Ollama's /api/chat endpoint with fail-fast timeouts."""

    def __init__(
        self,
        base_url: str,
        model: str,
        *,
        timeout: float = 20.0,
        connect_timeout: float = 3.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.base_url = base_url.strip().rstrip("/")
        self.model = model.strip()
        self.timeout = httpx.Timeout(timeout, connect=min(connect_timeout, timeout))
        self._transport = transport

    @property
    def is_configured(self) -> bool:
        return bool(self.base_url and self.model)

    def _client(self) -> httpx.Client:
        transport = self._transport
        if transport is None and urlsplit(self.base_url).hostname == "localhost":
            # Avoid the ~2s IPv6 ::1 stall on Windows when Ollama listens on IPv4 127.0.0.1.
            transport = httpx.HTTPTransport(local_address="0.0.0.0")
        return httpx.Client(timeout=self.timeout, transport=transport)

    def chat(
        self,
        messages: list[dict[str, str]],
        *,
        json_mode: bool = False,
        temperature: float = 0.0,
        max_tokens: int = 128,
    ) -> str:
        """Send a non-streaming chat completion request and return the assistant text."""
        if not self.is_configured:
            raise OllamaError("Ollama client is not configured.")

        payload: dict[str, Any] = {
            "model": self.model,
            "stream": False,
            "options": {"temperature": temperature, "num_predict": max_tokens},
            "messages": messages,
        }
        if json_mode:
            payload["format"] = "json"

        url = f"{self.base_url}/api/chat"
        try:
            with self._client() as client:
                response = client.post(url, json=payload)
                response.raise_for_status()
                body = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise OllamaError(f"Ollama /api/chat request failed: {exc}") from exc

        if not isinstance(body, dict):
            raise OllamaError("Ollama returned a non-object JSON response.")
        message = body.get("message")
        if not isinstance(message, dict) or not isinstance(message.get("content"), str):
            raise OllamaError("Ollama response missing message.content.")
        return message["content"]

    def stream_chat(
        self,
        messages: list[dict[str, str]],
        *,
        temperature: float = 0.2,
        max_tokens: int = 180,
        repeat_penalty: float = 1.25,
    ) -> Iterator[str]:
        """Stream assistant text chunks from Ollama's NDJSON /api/chat endpoint."""
        if not self.is_configured:
            raise OllamaError("Ollama client is not configured.")

        payload: dict[str, Any] = {
            "model": self.model,
            "stream": True,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
                "repeat_penalty": repeat_penalty,
            },
            "messages": messages,
        }
        url = f"{self.base_url}/api/chat"
        try:
            with self._client() as client, client.stream("POST", url, json=payload) as response:
                response.raise_for_status()
                for line in response.iter_lines():
                    if not line or not line.strip():
                        continue
                    try:
                        chunk = json.loads(line)
                    except json.JSONDecodeError as exc:
                        raise OllamaError(f"Invalid JSON chunk from Ollama stream: {exc}") from exc
                    if not isinstance(chunk, dict):
                        continue
                    message = chunk.get("message")
                    if isinstance(message, dict):
                        text = message.get("content")
                        if isinstance(text, str) and text:
                            yield text
                    if chunk.get("done") is True:
                        break
        except OllamaError:
            raise
        except httpx.HTTPError as exc:
            raise OllamaError(f"Ollama streaming request failed: {exc}") from exc
