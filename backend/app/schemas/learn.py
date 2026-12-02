from datetime import datetime

from pydantic import BaseModel


class ContentSummary(BaseModel):
    slug: str
    topic: str
    audiences: list[str]
    language: str
    fallback: bool  # true when the text is English because the visitor's language is not ready
    title: str
    summary: str


class ContentDetail(ContentSummary):
    body: str
    published_at: datetime | None


class ContentList(BaseModel):
    items: list[ContentSummary]
    count: int
