"""Role-scoped registration invite links controlled by system_admin."""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

INVITABLE_ROLES: tuple[str, ...] = (
    "system_admin",
    "institution_admin",
    "analyst",
    "auditor",
    "subscriber",
)
SELECTABLE_ROLE_MODE = "selectable"
VALID_INVITE_MODES: frozenset[str] = frozenset((*INVITABLE_ROLES, SELECTABLE_ROLE_MODE))


def generate_invite_token() -> str:
    """Return a URL-safe 256-bit random token."""
    return secrets.token_urlsafe(32)


class RoleInviteLink(Base):
    __tablename__ = "role_invite_links"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    token: Mapped[str] = mapped_column(
        String(96), unique=True, index=True, default=generate_invite_token
    )
    role_name: Mapped[str] = mapped_column(String(50), index=True)
    label: Mapped[str] = mapped_column(String(120))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    max_uses: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    uses_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
