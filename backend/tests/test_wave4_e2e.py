from __future__ import annotations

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


@pytest.fixture
def wave4_db():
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


def test_wave4_end_to_end_command_center_workflow(wave4_db) -> None:
    """Full Wave 4 integration: Discovery -> Scoring -> Maturity -> Loopholes -> SBOM -> Threat Learner -> Lockdown."""
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id=uuid.uuid4(),
        role="system_admin",
        permissions=permissions_for("system_admin"),
        mfa_verified=True,
    )
    client = TestClient(app)

    # 1. Live Asset Discovery across all 7 domains
    disc = client.post("/api/v1/assets/discover")
    assert disc.status_code == 200
    assert disc.json()["summary"]["total"] >= 10

    # 2. Register an unhardened bank Linux endpoint
    reg = client.post(
        "/api/v1/assets",
        json={
            "asset_key": "endpoint:kigali-dc-node-01",
            "name": "Kigali DC Core Node 01",
            "category": "endpoint",
            "data_classification": "RESTRICTED",
            "criticality_tier": "tier_0",
            "owner": "dc-ops",
            "source": "agent_enrolled",
            "metadata": {"os": "Linux", "disk_encrypted": False, "firewall_active": False},
        },
    )
    assert reg.status_code == 201
    ep = reg.json()
    initial_score = ep["protection"]["score"]
    assert initial_score < 60

    # 3. Verify Command Center Overview + Bank Maturity Ladder
    ov = client.get("/api/v1/command-center/overview")
    assert ov.status_code == 200
    ov_data = ov.json()
    assert ov_data["maturity"]["current_level"] == "L1_BASELINE"
    assert len(ov_data["maturity"]["stages"]) == 3

    # 4. Run Security-Paradox Loophole Detector
    lp = client.get("/api/v1/command-center/loopholes")
    assert lp.status_code == 200
    assert lp.json()["total_checks"] == 7

    # 5. Run CISA KEV + OSV SBOM scan (air-gapped deterministic)
    sbom = client.get("/api/v1/command-center/sbom-scan?offline=true")
    assert sbom.status_code == 200
    assert sbom.json()["sbom_summary"]["total_packages"] >= 20

    # 6. Run Global Threat-News Learner + ingest breaking advisory
    tl = client.post(
        "/api/v1/command-center/threat-learner/ingest",
        json={
            "title": "New Linux Kernel Lateral-Movement Worm",
            "family": "Endpoint Worm",
            "severity": "CRITICAL",
            "vector": "Targets unfirewalled Linux endpoints",
            "target_categories": ["endpoint"],
            "summary": "Active exploit targeting bank data-center Linux hosts.",
            "cves": ["CVE-2026-77777"],
            "strengthening_plan": ["Isolate host network via nftables immediately"],
        },
    )
    assert tl.status_code == 200
    assert tl.json()["active_exposure_alerts"] >= 1

    # 7. Execute MFA-verified Emergency Network Lockdown on the exposed endpoint -> score improves
    lock = client.post(
        "/api/v1/command-center/actions/lockdown",
        json={
            "asset_id": ep["id"],
            "action": "isolate_network",
            "reason": "Mitigate active Linux worm exposure",
            "client_platform": "desktop",
        },
    )
    assert lock.status_code == 200
    locked_ep = lock.json()["asset"]
    assert locked_ep["metadata"]["network_isolated"] is True
    assert locked_ep["protection"]["score"] > initial_score
