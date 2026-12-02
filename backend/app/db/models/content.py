import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

KINDS = ("lesson", "scam", "checklist", "guide")
AUDIENCES = ("general", "elderly", "youth", "parents", "institutions")
STATUSES = ("draft", "in_review", "published")


class ContentItem(Base):
    """One piece of content: the idea. The words live in its translations."""

    __tablename__ = "content_items"
    __table_args__ = (
        UniqueConstraint("kind", "slug", name="uq_content_items_kind_slug"),
        CheckConstraint("kind IN ('lesson','scam','checklist','guide')", name="ck_content_items_kind"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(String(20))
    slug: Mapped[str] = mapped_column(String(100))
    topic: Mapped[str] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    audiences: Mapped[list["ContentAudience"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin"
    )
    translations: Mapped[list["ContentTranslation"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin"
    )


class ContentAudience(Base):
    """Who the content is for. One row per audience."""

    __tablename__ = "content_audiences"
    __table_args__ = (
        CheckConstraint(
            "audience IN ('general','elderly','youth','parents','institutions')",
            name="ck_content_audiences_audience",
        ),
    )

    content_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("content_items.id", ondelete="CASCADE"), primary_key=True
    )
    audience: Mapped[str] = mapped_column(String(20), primary_key=True)


class ContentTranslation(Base):
    """The words in one language, with its own review status.

    Only 'published' text is ever shown to the public or used by the chatbot, and a
    published text must name the person who reviewed it."""

    __tablename__ = "content_translations"
    __table_args__ = (
        UniqueConstraint("content_id", "language", name="uq_content_translations_content_language"),
        CheckConstraint(
            "status IN ('draft','in_review','published')", name="ck_content_translations_status"
        ),
        CheckConstraint(
            "status <> 'published' OR (reviewed_by IS NOT NULL AND published_at IS NOT NULL)",
            name="ck_content_translations_reviewed",
        ),
        Index("ix_content_translations_language_status", "language", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    content_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("content_items.id", ondelete="CASCADE")
    )
    language: Mapped[str] = mapped_column(String(5))
    title: Mapped[str] = mapped_column(String(200))
    summary: Mapped[str] = mapped_column(String(500))
    body: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(12), default="draft", server_default="draft")
    version: Mapped[int] = mapped_column(Integer, default=1, server_default="1")
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
