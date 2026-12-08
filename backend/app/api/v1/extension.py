"""Browser Extension API endpoints (Wave 5: w14-2 & w14-3)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.api.deps import DbSession
from app.services.extension_threat_proxy import (
    build_signed_delta_blocklist,
    check_url_via_proxy,
)

router = APIRouter(prefix="/extension", tags=["extension"])


class ExtensionUrlCheckRequest(BaseModel):
    url: str = Field(min_length=4, max_length=2048)
    enable_upstream: bool = True


@router.post("/check-url")
def extension_check_url(body: ExtensionUrlCheckRequest) -> dict[str, Any]:
    """SSRF-safe real-time URL verdict proxy for the MV3 browser extension."""
    return check_url_via_proxy(body.url, enable_upstream=body.enable_upstream)


@router.get("/blocklist")
def extension_signed_blocklist(db: DbSession) -> dict[str, Any]:
    """Return HMAC-SHA256 signed delta blocklist + MV3 declarativeNetRequest rules."""
    return build_signed_delta_blocklist(db)


@router.get("/health")
def extension_health(
    client_version: str = Query(default="1.0.0", max_length=32),
) -> dict[str, str]:
    return {"status": "ok", "extension_api": "v1", "client_version": client_version}
