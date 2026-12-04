import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Institution(Base):
    """Organization/institution registered for sender verification and brand protection."""

    __tablename__ = "institutions"
    __table_args__ = (Index("ix_institutions_approval_status", "approval_status"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(160))
    domain: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    contact_email: Mapped[str] = mapped_column(String(255))
    verification_token: Mapped[str] = mapped_column(String(64))
    domain_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    approval_status: Mapped[str] = mapped_column(String(20), default="pending")
    owner_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    approved_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class OfficialSender(Base):
    """Verified SMS sender ID, domain, phone number, or USSD code owned by an institution."""

    __tablename__ = "official_senders"
    __table_args__ = (Index("ix_official_senders_value", "value"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    institution_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("institutions.id", ondelete="CASCADE"),
        index=True,
    )
    kind: Mapped[str] = mapped_column(String(24))  # sms_sender | domain | phone | ussd
    value: Mapped[str] = mapped_column(String(160))
    label: Mapped[str] = mapped_column(String(160), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class BrandImpersonationAlert(Base):
    """Alert raised when a lookalike or unauthorized sender targets a verified institution."""

    __tablename__ = "brand_impersonation_alerts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    institution_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("institutions.id", ondelete="CASCADE"),
        index=True,
    )
    suspected_indicator: Mapped[str] = mapped_column(String(255))
    channel: Mapped[str] = mapped_column(String(40), default="web")
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(24), default="open")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class PhishingSimulation(Base):
    """Consent-gated staff phishing awareness simulation campaign."""

    __tablename__ = "phishing_simulations"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    institution_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("institutions.id", ondelete="CASCADE"),
        index=True,
    )
    campaign_name: Mapped[str] = mapped_column(String(160))
    target_department: Mapped[str] = mapped_column(String(120))
    template_type: Mapped[str] = mapped_column(String(40), default="password_reset")
    consent_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(24), default="completed")
    total_staff: Mapped[int] = mapped_column(Integer, default=25)
    reported_count: Mapped[int] = mapped_column(Integer, default=18)
    clicked_count: Mapped[int] = mapped_column(Integer, default=3)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
