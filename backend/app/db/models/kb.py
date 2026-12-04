import uuid
from datetime import datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    JSON,
    DateTime,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

EMBEDDING_DIM = 384


class KbChunk(Base):
    """Chunked bilingual knowledge base entry with pgvector embedding."""

    __tablename__ = "kb_chunks"
    __table_args__ = (
        UniqueConstraint(
            "source_kind",
            "source_slug",
            "language",
            "chunk_index",
            name="uq_kb_chunks_source_lang_idx",
        ),
        Index("ix_kb_chunks_lang_kind", "language", "source_kind"),
        Index(
            "ix_kb_chunks_embedding_hnsw",
            "embedding",
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    source_kind: Mapped[str] = mapped_column(String(20))
    source_slug: Mapped[str] = mapped_column(String(100))
    language: Mapped[str] = mapped_column(String(10))
    chunk_index: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text)
    embedding: Mapped[list[float]] = mapped_column(
        Vector(EMBEDDING_DIM).with_variant(JSON(), "sqlite")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
