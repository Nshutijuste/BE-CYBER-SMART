from __future__ import annotations

import json
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.auth_deps import CurrentUser, get_current_user
from app.api.deps import get_db
from app.core.permissions import permissions_for
from app.db.base import Base
from app.db.models.asset import SecurityAsset
from app.db.models.mfa_credential import MfaCredential
from app.db.models.refresh_token import RefreshToken
from app.db.models.user import Role, User
from app.main import app
from app.services.asset_scoring import (
    evaluate_asset_protection,
    score_to_grade,
    summarize_posture,
)


def _make_asset(
    *,
    key: str,
    category: str,
    classification: str = "RESTRICTED",
    tier: str = "tier_0",
    metadata: dict,
) -> SecurityAsset:
    return SecurityAsset(
        asset_key=key,
        name=key,
        category=category,
        data_classification=classification,
        criticality_tier=tier,
        owner="platform-security",
        source="manual",
        metadata_json=json.dumps(metadata),
    )


def test_grade_boundaries() -> None:
    assert score_to_grade(95) == "A"
    assert score_to_grade(90) == "A"
    assert score_to_grade(85) == "B"
    assert score_to_grade(72) == "C"
    assert score_to_grade(60) == "D"
    assert score_to_grade(40) == "F"


def test_hardened_vs_unhardened_asset_scores() -> None:
    hardened_backup = _make_asset(
        key="backup:worm_vault",
        category="backup",
        metadata={
            "worm_immutable": True,
            "encrypted_at_rest": True,
            "last_restore_drill": "2026-12-01",
        },
    )
    ev_good = evaluate_asset_protection(hardened_backup)
    assert ev_good["score"] == 100
    assert ev_good["grade"] == "A"
    assert ev_good["tier_label"] == "Tier 0 · Crown Jewel"
    assert ev_good["gaps"] == []

    weak_backup = _make_asset(
        key="backup:plain",
        category="backup",
        metadata={"worm_immutable": False, "encrypted_at_rest": False, "last_restore_drill": None},
    )
    ev_bad = evaluate_asset_protection(weak_backup)
    assert ev_bad["score"] == 0
    assert ev_bad["grade"] == "F"
    assert len(ev_bad["gaps"]) == 3

    env_key = _make_asset(
        key="key:jwt_signing_key",
        category="crypto_key",
        metadata={
            "configured": True,
            "meets_min_length": True,
            "kms_hsm_backed": False,
            "cookies_secure_mode": False,
        },
    )
    ev_key = evaluate_asset_protection(env_key)
    assert ev_key["score"] == 35
    assert ev_key["grade"] == "F"
    assert any(g["control_id"] == "key_kms_hsm" for g in ev_key["gaps"])


def test_tier0_weighting_dominates_posture() -> None:
    # Tier 0 asset with score 0 (weight 3) + Tier 2 asset with score 100 (weight 1) -> weighted avg 25
    t0_weak = _make_asset(
        key="backup:t0",
        category="backup",
        tier="tier_0",
        metadata={"worm_immutable": False, "encrypted_at_rest": False, "last_restore_drill": None},
    )
    t2_strong = _make_asset(
        key="endpoint:t2",
        category="endpoint",
        tier="tier_2",
        classification="INTERNAL",
        metadata={"disk_encrypted": True, "firewall_active": True, "os": "Linux"},
    )
    posture = summarize_posture([t0_weak, t2_strong])
    assert posture["overall_score"] == 25
    assert posture["overall_grade"] == "F"
    assert posture["crown_jewel_score"] == 0
    assert posture["by_grade"]["A"] == 1
    assert posture["by_grade"]["F"] == 1
    assert posture["priority_gaps"][0]["criticality_tier"] == "tier_0"


@pytest.fixture
def scoring_db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(
        engine,
        tables=[
            Role.__table__,
            User.__table__,
            MfaCredential.__table__,
            RefreshToken.__table__,
            SecurityAsset.__table__,
        ],
    )
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
    app.dependency_overrides.clear()


def test_posture_endpoint_and_grade_filter(scoring_db) -> None:
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=True,
    )
    client = TestClient(app)

    posture_res = client.get("/api/v1/assets/posture")
    assert posture_res.status_code == 200
    posture = posture_res.json()
    assert 0 <= posture["overall_score"] <= 100
    assert posture["overall_grade"] in {"A", "B", "C", "D", "F"}
    assert posture["total_assets"] > 0
    assert isinstance(posture["priority_gaps"], list)

    # Filter by Grade F (unhardened dev backup & env keys should surface)
    list_res = client.get("/api/v1/assets?grade=F")
    assert list_res.status_code == 200
    data = list_res.json()
    assert "posture" in data
    assert data["count"] >= 1
    assert all(item["protection"]["grade"] == "F" for item in data["items"])
