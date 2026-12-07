"""Admin endpoints for creating and activating/deactivating role invite links."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from app.api.auth_deps import CurrentUser, csrf_protect, require_permission
from app.api.deps import DbSession
from app.core.errors import NotFoundError
from app.core.permissions import Permission
from app.db.models.invite_link import RoleInviteLink
from app.services.invite_service import create_invite_link

router = APIRouter(prefix="/invites", tags=["invites"])

InviteMode = Literal[
    "system_admin",
    "institution_admin",
    "analyst",
    "auditor",
    "subscriber",
    "selectable",
]


class CreateInviteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role_name: InviteMode
    label: str = Field(min_length=2, max_length=120)
    max_uses: int | None = Field(default=None, ge=1, le=500)
    expires_in_hours: int | None = Field(default=None, ge=1, le=8760)


class ToggleInviteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool | None = None


class InviteLinkOut(BaseModel):
    id: uuid.UUID
    token: str
    role_name: str
    label: str
    is_active: bool
    max_uses: int | None
    uses_count: int
    expires_at: datetime | None
    created_at: datetime


def _serialize(link: RoleInviteLink) -> InviteLinkOut:
    return InviteLinkOut(
        id=link.id,
        token=link.token,
        role_name=link.role_name,
        label=link.label,
        is_active=link.is_active,
        max_uses=link.max_uses,
        uses_count=link.uses_count,
        expires_at=link.expires_at,
        created_at=link.created_at,
    )


@router.get("")
def list_invites(
    db: DbSession,
    _: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_USERS))],
) -> list[InviteLinkOut]:
    rows = db.scalars(
        select(RoleInviteLink).order_by(RoleInviteLink.created_at.desc())
    ).all()
    return [_serialize(row) for row in rows]


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(csrf_protect)],
)
def create_invite(
    data: CreateInviteRequest,
    db: DbSession,
    admin: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_USERS))],
) -> InviteLinkOut:
    link = create_invite_link(
        db,
        role_name=data.role_name,
        label=data.label,
        created_by=admin.id,
        max_uses=data.max_uses,
        expires_in_hours=data.expires_in_hours,
    )
    return _serialize(link)


@router.post(
    "/{invite_id}/toggle",
    dependencies=[Depends(csrf_protect)],
)
def toggle_invite(
    invite_id: uuid.UUID,
    db: DbSession,
    _: Annotated[CurrentUser, Depends(require_permission(Permission.MANAGE_USERS))],
    body: ToggleInviteRequest | None = None,
) -> InviteLinkOut:
    link = db.get(RoleInviteLink, invite_id)
    if link is None:
        raise NotFoundError("Invitation link not found.")
    link.is_active = (not link.is_active) if (body is None or body.is_active is None) else body.is_active
    db.add(link)
    db.commit()
    db.refresh(link)
    return _serialize(link)
