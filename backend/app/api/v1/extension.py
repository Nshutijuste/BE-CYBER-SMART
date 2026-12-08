"""Browser Extension API endpoints (Wave 5: w14-2..w15-6)."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.api.auth_deps import CurrentUser, csrf_protect, get_current_user
from app.api.deps import DbSession
from app.services.extension_feedback_sync import (
    get_feedback_stats,
    load_encrypted_sync_profile,
    save_encrypted_sync_profile,
    submit_zero_pii_feedback,
)
from app.services.extension_threat_proxy import (
    build_signed_delta_blocklist,
    check_url_via_proxy,
)

router = APIRouter(prefix="/extension", tags=["extension"])


class ExtensionUrlCheckRequest(BaseModel):
    url: str = Field(min_length=4, max_length=2048)
    enable_upstream: bool = True


class ExtensionZeroPiiFeedbackRequest(BaseModel):
    domain_hash: str = Field(min_length=64, max_length=64)
    verdict_feedback: str = Field(min_length=4, max_length=32)
    signal_kinds: list[str] = Field(default_factory=list, max_length=20)
    feature_vector: dict[str, float] = Field(default_factory=dict)


class ExtensionSyncProfileRequest(BaseModel):
    language: str = Field(default="en", max_length=5)
    protectionEnabled: bool = True
    strictHttpsWarn: bool = True
    trustedDomains: list[str] = Field(default_factory=list, max_length=100)


@router.post("/check-url")
def extension_check_url(body: ExtensionUrlCheckRequest) -> dict[str, Any]:
    """SSRF-safe real-time URL verdict proxy for the MV3 browser extension."""
    return check_url_via_proxy(body.url, enable_upstream=body.enable_upstream)


@router.get("/blocklist")
def extension_signed_blocklist(db: DbSession) -> dict[str, Any]:
    """Return HMAC-SHA256 signed delta blocklist + MV3 declarativeNetRequest rules."""
    return build_signed_delta_blocklist(db)


@router.post("/feedback")
def extension_zero_pii_feedback(body: ExtensionZeroPiiFeedbackRequest) -> dict[str, Any]:
    """Accept zero-PII structural feedback for Isolation Forest anomaly calibration (w15-6)."""
    try:
        return submit_zero_pii_feedback(
            domain_hash=body.domain_hash,
            verdict_feedback=body.verdict_feedback,
            signal_kinds=body.signal_kinds,
            feature_vector=body.feature_vector,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc


@router.get("/feedback/stats")
def extension_feedback_stats() -> dict[str, Any]:
    """Return aggregate zero-PII self-learning feedback & Isolation Forest readiness stats."""
    return get_feedback_stats()


@router.put("/sync", dependencies=[Depends(csrf_protect)])
def extension_save_sync_profile(
    body: ExtensionSyncProfileRequest,
    user: Annotated[CurrentUser, Depends(get_current_user)],
) -> dict[str, Any]:
    """Encrypt (AES-256-GCM + owner AAD) and store cross-device extension preferences (w15-6)."""
    return save_encrypted_sync_profile(user_id=str(user.id), profile=body.model_dump())


@router.get("/sync")
def extension_load_sync_profile(
    user: Annotated[CurrentUser, Depends(get_current_user)],
) -> dict[str, Any]:
    """Decrypt and return the authenticated user's cross-device extension preferences (w15-6)."""
    return load_encrypted_sync_profile(user_id=str(user.id))


@router.get("/health")
def extension_health(
    client_version: str = Query(default="1.0.0", max_length=32),
) -> dict[str, str]:
    return {"status": "ok", "extension_api": "v1", "client_version": client_version}
