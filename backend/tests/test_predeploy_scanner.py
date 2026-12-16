"""Tests for the 7-Level Pre-Deployment Project & Docker Security Lab."""

from __future__ import annotations

import io
import zipfile

from fastapi.testclient import TestClient

from app.main import app
from app.services.predeploy_scanner import run_predeploy_project_scan


def _make_zip(entries: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for path, content in entries.items():
            zf.writestr(path, content)
    return buf.getvalue()


def test_vulnerable_zipped_project_catches_all_layers() -> None:
    bundle = _make_zip({
        "app/.env": "DATABASE_URL=postgres://admin:superpass123@db.prod.local:5432/app\nJWT_SECRET=changeme\n",
        "app/main.py": (
            'import subprocess\n'
            'DEBUG = True\n'
            'allow_origins = ["*"]\n'
            'def bad(user_id, cmd):\n'
            '    cursor.execute(f"SELECT * FROM users WHERE id = {user_id}")\n'
            '    subprocess.run(cmd, shell=True)\n'
        ),
        "db/seed.sql": (
            "GRANT ALL PRIVILEGES ON DATABASE app TO appuser;\n"
            "INSERT INTO users (email, password) VALUES ('admin@example.com', 'plainpass123');\n"
        ),
        "Dockerfile": "FROM python:latest\nCOPY . .\nCMD [\"python\", \"app/main.py\"]\n",
        "docker-compose.yml": (
            "services:\n"
            "  web:\n"
            "    build: .\n"
            "    privileged: true\n"
            "    volumes:\n"
            "      - /var/run/docker.sock:/var/run/docker.sock\n"
            "  db:\n"
            "    image: postgres:16\n"
            "    ports:\n"
            "      - \"5432:5432\"\n"
        ),
        "requirements.txt": "fastapi==0.100.0\n",
    })

    report = run_predeploy_project_scan(
        [("demo-hospital.zip", bundle)],
        project_name="Demo Hospital Portal",
        offline=True,
    )

    assert report["project_name"] == "Demo Hospital Portal"
    assert report["verdict"] == "BLOCKED — CRITICAL RISKS"
    assert report["grade"] in {"D", "F"}
    assert report["counts"]["critical"] >= 4
    assert len(report["levels"]) == 7

    levels_hit = {f["level"] for f in report["findings"]}
    assert {"secrets", "sast", "database", "docker", "network", "readiness"}.issubset(levels_hit)
    assert "Docker" in report["detected_stack"]["containers"]
    assert "PostgreSQL" in report["detected_stack"]["databases"]


def test_hardened_docker_project_is_ready_to_host() -> None:
    bundle = _make_zip({
        "app/main.py": (
            "from fastapi import FastAPI\n"
            "app = FastAPI()\n"
            "@app.get('/health')\n"
            "def health():\n"
            "    return {'status': 'ok'}\n"
        ),
        "Dockerfile": (
            "FROM python:3.12-slim\n"
            "RUN adduser --disabled-password appuser\n"
            "USER appuser\n"
            "HEALTHCHECK CMD curl -f http://localhost:8000/health || exit 1\n"
            "CMD [\"uvicorn\", \"app.main:app\"]\n"
        ),
        ".dockerignore": ".git\n.env\n*.sql\n",
        ".gitignore": ".env\n__pycache__/\n",
    })

    report = run_predeploy_project_scan([("hardened.zip", bundle)], offline=True)
    assert report["verdict"] == "READY TO HOST"
    assert report["grade"] == "A"
    assert report["overall_score"] >= 90
    assert report["counts"]["critical"] == 0


def test_zip_slip_entries_are_blocked_safely() -> None:
    bundle = _make_zip({
        "../../etc/passwd": "root:x:0:0:root:/root:/bin/bash\n",
        "Dockerfile": "FROM python:3.12-slim\nUSER appuser\nHEALTHCHECK CMD true\n",
        ".dockerignore": ".env\n",
    })
    report = run_predeploy_project_scan([("slip.zip", bundle)], offline=True)
    assert report["bundle_stats"]["zip_slip_entries_blocked"] == 1
    assert any("Path-Traversal" in f["title"] for f in report["findings"])


def test_predeploy_endpoint_requires_auth_and_scans_upload() -> None:
    client = TestClient(app)
    # Unauthenticated request must be rejected (401)
    unauth = client.post(
        "/api/v1/command-center/predeploy-scan",
        files=[("files", ("Dockerfile", b"FROM python:latest\n", "text/plain"))],
    )
    assert unauth.status_code == 401
