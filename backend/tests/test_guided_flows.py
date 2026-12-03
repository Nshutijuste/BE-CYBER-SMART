from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

FLOW_CATEGORIES = (
    "mobile_money_scam",
    "account_hijack",
    "phishing_link",
    "extortion_or_impersonation",
)


def test_list_four_guided_flows_in_all_languages():
    for lang in ("en", "rw", "fr"):
        res = client.get(f"/api/v1/triage/flows?lang={lang}")
        assert res.status_code == 200
        body = res.json()
        assert body["count"] == 4
        assert [f["category"] for f in body["flows"]] == list(FLOW_CATEGORIES)
        for flow in body["flows"]:
            assert flow["language"] == lang
            assert len(flow["steps"]) == 4
            assert all(s["title"] and s["instruction"] and s["warning"] for s in flow["steps"])


def test_get_single_guided_flow_and_404_for_unknown():
    res = client.get("/api/v1/triage/flows/mobile_money_scam?lang=rw")
    assert res.status_code == 200
    body = res.json()
    assert body["category"] == "mobile_money_scam"
    assert body["language"] == "rw"
    assert len(body["steps"]) == 4

    missing = client.get("/api/v1/triage/flows/unknown_cat")
    assert missing.status_code == 404
