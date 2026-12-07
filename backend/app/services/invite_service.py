"""Role-scoped registration invite link validation and management."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import InvalidInviteError
from app.db.models.invite_link import (
    INVITABLE_ROLES,
    SELECTABLE_ROLE_MODE,
    VALID_INVITE_MODES,
    RoleInviteLink,
)


@dataclass(frozen=True)
class InvitePreview:
    valid: bool
    role_name: str | None
    label: str | None
    selectable_roles: list[str]
    reason: str | None = None


def _is_expired(link: RoleInviteLink, now: datetime) -> bool:
    if link.expires_at is None:
        return False
    exp = link.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=UTC)
    return exp <= now


def preview_invite(db: Session, token: str) -> InvitePreview:
    """Inspect an invite token without consuming it."""
    link = db.scalar(select(RoleInviteLink).where(RoleInviteLink.token == token.strip()))
    if link is None:
        return InvitePreview(
            valid=False,
            role_name=None,
            label=None,
            selectable_roles=[],
            reason="not_found",
        )
    if not link.is_active:
        return InvitePreview(
            valid=False,
            role_name=link.role_name,
            label=link.label,
            selectable_roles=[],
            reason="inactive",
        )
    now = datetime.now(UTC)
    if _is_expired(link, now):
        return InvitePreview(
            valid=False,
            role_name=link.role_name,
            label=link.label,
            selectable_roles=[],
            reason="expired",
        )
    if link.max_uses is not None and link.uses_count >= link.max_uses:
        return InvitePreview(
            valid=False,
            role_name=link.role_name,
            label=link.label,
            selectable_roles=[],
            reason="exhausted",
        )

    selectable = list(INVITABLE_ROLES) if link.role_name == SELECTABLE_ROLE_MODE else []
    return InvitePreview(
        valid=True,
        role_name=link.role_name,
        label=link.label,
        selectable_roles=selectable,
    )


def validate_invite_for_registration(
    db: Session,
    token: str,
    selected_role: str | None = None,
) -> tuple[str, RoleInviteLink]:
    """Validate an invite token without consuming it yet; returns (granted_role, link)."""
    link = db.scalar(select(RoleInviteLink).where(RoleInviteLink.token == token.strip()))
    now = datetime.now(UTC)
    if (
        link is None
        or not link.is_active
        or _is_expired(link, now)
        or (link.max_uses is not None and link.uses_count >= link.max_uses)
    ):
        raise InvalidInviteError()

    if link.role_name == SELECTABLE_ROLE_MODE:
        if not selected_role or selected_role not in INVITABLE_ROLES:
            raise InvalidInviteError("Please choose a valid role for this invitation link.")
        granted_role = selected_role
    else:
        if link.role_name not in INVITABLE_ROLES:
            raise InvalidInviteError()
        granted_role = link.role_name

    return granted_role, link


def consume_invite(db: Session, link: RoleInviteLink) -> None:
    """Record one successful registration against an already-validated invite link."""
    link.uses_count += 1
    db.add(link)
    db.commit()


def create_invite_link(
    db: Session,
    *,
    role_name: str,
    label: str,
    created_by: uuid.UUID | None,
    max_uses: int | None = None,
    expires_in_hours: int | None = None,
) -> RoleInviteLink:
    if role_name not in VALID_INVITE_MODES:
        raise InvalidInviteError("Unsupported role for invitation link.")
    expires_at = (
        datetime.now(UTC) + timedelta(hours=expires_in_hours)
        if expires_in_hours is not None
        else None
    )
    link = RoleInviteLink(
        role_name=role_name,
        label=label.strip() or f"{role_name} invite",
        is_active=True,
        max_uses=max_uses,
        created_by=created_by,
        expires_at=expires_at,
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return link
