import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ContentReview(Base):
    """Community member review & clarity feedback on public learning content."""

    __tablename__ = "content_reviews"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    content_slug: Mapped[str] = mapped_column(String(100), index=True)
    language: Mapped[str] = mapped_column(String(8), default="en")
    helpful: Mapped[bool] = mapped_column(Boolean, default=True)
    clarity_score: Mapped[int] = mapped_column(Integer, default=5)
    comment: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
