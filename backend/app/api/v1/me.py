import re
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.auth_deps import CurrentUser, get_current_user
from app.schemas.auth import MeResponse

router = APIRouter(tags=["me"])


def _display_name_for(email: str | None, phone: str | None) -> str | None:
    if email:
        local = email.split("@", 1)[0]
        parts = [p for p in re.split(r"[._\-+]+", local) if p]
        if parts:
            return " ".join(p.capitalize() for p in parts)
        return local
    return phone


@router.get("/me")
def me(user: Annotated[CurrentUser, Depends(get_current_user)]) -> MeResponse:
    return MeResponse(
        id=user.id,
        role=user.role,
        permissions=sorted(p.value for p in user.permissions),
        mfa_verified=user.mfa_verified,
        email=user.email,
        phone=user.phone,
        display_name=_display_name_for(user.email, user.phone),
    )
