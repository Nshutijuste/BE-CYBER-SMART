from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_scam_drills_list_and_grading() -> None:
    res = client.get("/api/v1/learn/drills?lang=rw")
    assert res.status_code == 200
    data = res.json()
    assert data["count"] >= 5
    first_id = data["drills"][0]["id"]

    ans = client.post(
        f"/api/v1/learn/drills/{first_id}/answer",
        json={"selected_scam": True, "lang": "rw"},
    )
    assert ans.status_code == 200
    assert ans.json()["correct"] is True
    assert ans.json()["key_clue"]

    safe_ans = client.post(
        "/api/v1/learn/drills/drill-official-bk/answer",
        json={"selected_scam": False, "lang": "en"},
    )
    assert safe_ans.status_code == 200
    assert safe_ans.json()["correct"] is True
    assert safe_ans.json()["is_scam"] is False

    assert (
        client.post(
            "/api/v1/learn/drills/missing-drill/answer",
            json={"selected_scam": True, "lang": "en"},
        ).status_code
        == 404
    )
