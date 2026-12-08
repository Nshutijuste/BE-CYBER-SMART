"""Tests for the defensive Pre-Launch Security Gate (offline & staging checks)."""

from __future__ import annotations

from app.services.prelaunch_gate import run_prelaunch_security_gate


def test_prelaunch_gate_blocks_leaked_secrets_and_debug_mode():
    res = run_prelaunch_security_gate(
        project_name="Kigali Clinic Portal",
        planned_domain="kigaliclinic.rw",
        config_or_html=(
            "DEBUG=true\n"
            "DATABASE_URL=postgresql://admin:supersecret@db:5432/clinic\n"
            "Access-Control-Allow-Origin: *\n"
        ),
        dependencies_text='{"dependencies": {"next": "latest", "react": "19.0.0"}}',
    )
    assert res["verdict"] == "BLOCKED_FIX_BEFORE_LAUNCH"
    assert res["score"] < 80
    failed_ids = {c["id"] for c in res["checks"] if not c["passed"]}
    assert "static-secrets" in failed_ids
    assert "static-debug-flag" in failed_ids
    assert "static-cors" in failed_ids
    assert "dep-unpinned-npm" in failed_ids
    assert any("kigaliclinic.rw" in rec for rec in res["dns_launch_blueprint"])


def test_prelaunch_gate_passes_clean_config_and_pinned_deps():
    res = run_prelaunch_security_gate(
        project_name="Clean Bank App",
        planned_domain="cleanbank.rw",
        config_or_html="server_name cleanbank.rw;\nDEBUG=false\n",
        dependencies_text="fastapi==0.162.0\nuvicorn==0.54.0\n",
    )
    assert res["verdict"] == "READY_TO_PUBLISH"
    assert res["score"] == 100
    assert "Nginx" in res["detected_architecture"]
    assert "FastAPI / Python" in res["detected_architecture"]
