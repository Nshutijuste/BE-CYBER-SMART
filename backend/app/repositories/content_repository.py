from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import ContentAudience, ContentItem, ContentTranslation
from app.domain.content import DEFAULT_LANGUAGE, ContentView
from app.repositories._time import aware


def _published_text(item: ContentItem, language: str) -> ContentTranslation | None:
    """The reviewed text in the visitor's language, or else the reviewed English text.
    Drafts and texts still in review are never returned."""
    live = {t.language: t for t in item.translations if t.status == "published"}
    return live.get(language) or live.get(DEFAULT_LANGUAGE)


def _view(item: ContentItem, text: ContentTranslation, requested: str) -> ContentView:
    return ContentView(
        kind=item.kind,
        slug=item.slug,
        topic=item.topic,
        audiences=tuple(sorted(a.audience for a in item.audiences)),
        language=text.language,
        requested_language=requested,
        title=text.title,
        summary=text.summary,
        body=text.body,
        published_at=aware(text.published_at),
    )


class SqlContentRepository:
    """Read-only: the public side can look at content but never change it."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def list_published(
        self, *, kind: str, language: str, audience: str | None, topic: str | None
    ) -> list[ContentView]:
        query = select(ContentItem).where(ContentItem.kind == kind)
        if topic:
            query = query.where(ContentItem.topic == topic)
        if audience:
            query = query.where(ContentItem.audiences.any(ContentAudience.audience == audience))
        items = self._session.scalars(query.order_by(ContentItem.created_at, ContentItem.slug))
        views = []
        for item in items:
            text = _published_text(item, language)
            if text is not None:
                views.append(_view(item, text, language))
        return views

    def get_published(self, *, kind: str, slug: str, language: str) -> ContentView | None:
        item = self._session.scalars(
            select(ContentItem).where(ContentItem.kind == kind, ContentItem.slug == slug)
        ).first()
        if item is None:
            return None
        text = _published_text(item, language)
        return None if text is None else _view(item, text, language)
