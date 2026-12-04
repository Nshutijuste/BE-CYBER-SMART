import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

REPORT_CATEGORIES = (
    "mobile_money_scam",
    "account_hijack",
    "phishing_link",
    "extortion_or_impersonation",
    "other",
)

REPORT_CHANNELS = ("sms", "whatsapp", "call", "website", "app", "other")
REPORT_STATUSES = ("submitted", "triaged", "investigating", "resolved", "closed")


class ScamReport(Base):
    """Incident/scam report submitted anonymously or with optional contact details."""

    __tablename__ = "scam_reports"
    __table_args__ = (
        Index("ix_scam_reports_status_created", "status", "created_at"),
        Index("ix_scam_reports_user_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    reference_code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=True)
    reporter_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    reporter_contact: Mapped[str | None] = mapped_column(String(200), nullable=True)
    category: Mapped[str] = mapped_column(String(40))
    channel: Mapped[str] = mapped_column(String(40), default="other")
    suspect_identifier: Mapped[str | None] = mapped_column(String(200), nullable=True)
    amount_lost_rwf: Mapped[int | None] = mapped_column(Integer, nullable=True)
    summary: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="submitted")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
