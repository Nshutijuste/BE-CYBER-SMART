"""Unified Desktop Guard & Mobile App API endpoints (Wave 6)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.services.client_registry import (
    check_file_hash_reputation,
    get_fleet_summary,
    record_client_heartbeat,
)

router = APIRouter(prefix="/clients", tags=["clients"])


class ClientHeartbeatRequest(BaseModel):
    device_hash: str = Field(min_length=64, max_length=64)
    platform: str = Field(min_length=3, max_length=32)
    os_family: str = Field(min_length=2, max_length=24)
    app_version: str = Field(default="1.0.0", max_length=32)
    protection_enabled: bool = True
    blocked_today: int = Field(default=0, ge=0, le=100000)


class FileHashCheckRequest(BaseModel):
    sha256: str = Field(min_length=64, max_length=64)
    filename: str = Field(default="", max_length=255)
    size_bytes: int = Field(default=0, ge=0)


@router.post("/heartbeat")
def client_heartbeat(body: ClientHeartbeatRequest) -> dict[str, Any]:
    """Record a zero-PII protection heartbeat from Desktop Guard, Mobile App, or Extension."""
    try:
        return record_client_heartbeat(
            device_hash=body.device_hash,
            platform=body.platform,
            os_family=body.os_family,
            app_version=body.app_version,
            protection_enabled=body.protection_enabled,
            blocked_today=body.blocked_today,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc


@router.post("/file-hash-check")
def client_file_hash_check(body: FileHashCheckRequest) -> dict[str, Any]:
    """Evaluate a file's SHA-256 hash and filename heuristics for Desktop Guard & Mobile App."""
    try:
        return check_file_hash_reputation(
            sha256=body.sha256,
            filename=body.filename,
            size_bytes=body.size_bytes,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc


@router.get("/fleet-summary")
def client_fleet_summary() -> dict[str, Any]:
    """Return aggregate zero-PII endpoint protection summary across Browser, Desktop, and Mobile."""
    return get_fleet_summary()
