"""Copies content from the files into the database. Safe to run again and again."""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import ContentAudience, ContentItem, ContentTranslation
from app.services.content_loader import ContentSource, TextSource


class ReviewerRequiredError(Exception):
    """A text is marked 'published' but nobody was named as its reviewer."""


@dataclass
class SyncReport:
    items_created: int = 0
    texts_created: int = 0
    texts_updated: int = 0
    texts_unchanged: int = 0


def _same(current: ContentTranslation, text: TextSource) -> bool:
    return (current.title, current.summary, current.body, current.status) == (
        text.title,
        text.summary,
        text.body,
        text.status,
    )


def _apply(row: ContentTranslation, text: TextSource, reviewer_id: uuid.UUID | None, now: datetime):
    live = text.status == "published"
    row.title, row.summary, row.body, row.status = text.title, text.summary, text.body, text.status
    row.reviewed_by = reviewer_id if live else None
    row.published_at = now if live else None
    row.updated_at = now


def sync_content(
    db: Session,
    sources: list[ContentSource],
    *,
    reviewer_id: uuid.UUID | None,
    now: datetime,
) -> SyncReport:
    """The caller commits, or rolls back if this raises, so a run is all or nothing."""
    report = SyncReport()
    for source in sources:
        item = db.scalars(
            select(ContentItem).where(ContentItem.kind == source.kind, ContentItem.slug == source.slug)
        ).first()
        if item is None:
            item = ContentItem(kind=source.kind, slug=source.slug, topic=source.topic)
            db.add(item)
            report.items_created += 1
        item.topic = source.topic

        wanted = set(source.audiences)
        have = {a.audience for a in item.audiences}
        item.audiences = [a for a in item.audiences if a.audience in wanted] + [
            ContentAudience(audience=a) for a in sorted(wanted - have)
        ]

        existing = {t.language: t for t in item.translations}
        for language, text in source.texts.items():
            current = existing.get(language)
            if current is not None and _same(current, text):
                report.texts_unchanged += 1
                continue
            if text.status == "published" and reviewer_id is None:
                raise ReviewerRequiredError(
                    f"{text.path} is marked published. Run again with --reviewer EMAIL."
                )
            if current is None:
                row = ContentTranslation(language=language, version=1)
                _apply(row, text, reviewer_id, now)
                item.translations.append(row)
                report.texts_created += 1
            else:
                _apply(current, text, reviewer_id, now)
                current.version += 1
                report.texts_updated += 1
    return report
