"""What the public Learn Hub shows. Plain data, no database."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

SUPPORTED_LANGUAGES = ("en", "rw", "fr")
DEFAULT_LANGUAGE = "en"


@dataclass(frozen=True)
class ContentView:
    kind: str
    slug: str
    topic: str
    audiences: tuple[str, ...]
    language: str  # the language of the text that is shown
    requested_language: str  # the language the visitor asked for
    title: str
    summary: str
    body: str
    published_at: datetime | None

    @property
    def is_fallback(self) -> bool:
        return self.language != self.requested_language


class ContentRepository(Protocol):
    def list_published(
        self, *, kind: str, language: str, audience: str | None, topic: str | None
    ) -> list[ContentView]: ...

    def get_published(self, *, kind: str, slug: str, language: str) -> ContentView | None: ...
