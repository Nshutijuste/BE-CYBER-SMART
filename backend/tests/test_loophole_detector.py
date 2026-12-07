from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api.auth_deps import CurrentUser, get_current_user
from app.core.config import Settings
from app.core.permissions import permissions_for
from app.main import app
from app.services.loophole_detector import run_loophole_scan


def test_loophole_detector_flags_paradoxes_in_dev_and_clears_in_hardened_prod(tmp_path: Path) -> None:
    # 1. Hardened production environment (no local .env, HTTPS, VT key, 1-day refresh, strict CSP)
    (tmp_path / "frontend").mkdir()
    (tmp_path / "frontend" / "next.config.ts").write_text(
        'headers: [{ key: "Content-Security-Policy", value: "default-src \'self\'" }, { key: "X-Frame-Options", value: "DENY" }]',
        encoding="utf-8",
    )
    (tmp_path / "backend" / "app" / "api").mkdir(parents=True)

    prod_settings = Settings(
        app_env="production",
        frontend_origin="https://becybersmart.gov.rw",
        virustotal_api_key=SecretStr("vt-live-key-1234567890"),
        refresh_token_days=1,
        database_url=SecretStr("postgresql://u:p@db:5432/bcs"),
        jwt_signing_key=SecretStr("k" * 40),
        hmac_secret=SecretStr("h" * 40),
        field_encryption_key=SecretStr("f" * 40),
    )
    clean_app = FastAPI()
    prod_report = run_loophole_scan(
        app=clean_app,
        settings=prod_settings,
        repo_root=tmp_path,
        env_file=tmp_path / "nonexistent.env",
    )
    assert prod_report["total_checks"] == 7
    assert prod_report["open_loopholes"] == 0
    assert prod_report["mitigated_checks"] == 7

    # 2. Unhardened dev environment with raw XFF trust + co-located .env
    (tmp_path / ".env").write_text("JWT_SIGNING_KEY=demo\n", encoding="utf-8")
    (tmp_path / "backend" / "app" / "api" / "bad.py").write_text(
        'ip = request.headers.get("X-Forwarded-For")\n',
        encoding="utf-8",
    )
    (tmp_path / "frontend" / "next.config.ts").write_text("export default {};\n", encoding="utf-8")

    dev_settings = Settings(
        app_env="development",
        frontend_origin="http://localhost:3000",
        virustotal_api_key=None,
        refresh_token_days=14,
        database_url=SecretStr("postgresql://u:p@localhost:5432/bcs"),
        jwt_signing_key=SecretStr("k" * 40),
        hmac_secret=SecretStr("h" * 40),
        field_encryption_key=SecretStr("f" * 40),
    )
    dev_report = run_loophole_scan(
        app=clean_app,
        settings=dev_settings,
        repo_root=tmp_path,
        env_file=tmp_path / ".env",
    )
    by_code = {f["code"]: f for f in dev_report["findings"]}
    assert by_code["PARADOX-01"]["status"] == "OPEN"  # co-located .env
    assert by_code["PARADOX-02"]["status"] == "OPEN"  # XFF spoof
    assert by_code["PARADOX-04"]["status"] == "OPEN"  # missing CSP
    assert by_code["PARADOX-05"]["status"] == "OPEN"  # missing VT key
    assert by_code["PARADOX-06"]["status"] == "OPEN"  # plain HTTP
    assert by_code["PARADOX-07"]["status"] == "OPEN"  # 14-day refresh


def test_loopholes_endpoint_rbac_and_response() -> None:
    client = TestClient(app)
    assert client.get("/api/v1/command-center/loopholes").status_code == 401

    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=True,
    )
    try:
        res = client.get("/api/v1/command-center/loopholes")
        assert res.status_code == 200
        body = res.json()
        assert body["total_checks"] == 7
        assert len(body["findings"]) == 7
    finally:
        app.dependency_overrides.clear()
