import uuid
from datetime import datetime

from sqlalchemy import DateTime, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class SecurityAsset(Base):
    """Crown-jewel & infrastructure asset tracked by the live inventory engine."""

    __tablename__ = "security_assets"
    __table_args__ = (
        Index("ix_security_assets_cat_tier", "category", "criticality_tier"),
        Index("ix_security_assets_class", "data_classification"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    asset_key: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(180))
    # database | users | role | crypto_key | api | backup | endpoint
    category: Mapped[str] = mapped_column(String(32))
    # PUBLIC | INTERNAL | CONFIDENTIAL | RESTRICTED
    data_classification: Mapped[str] = mapped_column(String(24), default="INTERNAL")
    # tier_0 (Crown Jewel) | tier_1 (Critical) | tier_2 (Standard)
    criticality_tier: Mapped[str] = mapped_column(String(16), default="tier_1")
    owner: Mapped[str] = mapped_column(String(80), default="platform-security")
    # auto_discovered | manual | agent_enrolled
    source: Mapped[str] = mapped_column(String(24), default="auto_discovered")
    # Non-secret JSON telemetry (row counts, key storage, auth posture, OS, etc.)
    metadata_json: Mapped[str] = mapped_column(Text, default="{}")
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
