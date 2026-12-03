from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_list_verified_contacts_in_all_languages():
    for lang in ("en", "rw", "fr"):
        res = client.get(f"/api/v1/triage/contacts?lang={lang}")
        assert res.status_code == 200
        body = res.json()
        assert body["language"] == lang
        assert body["count"] == 5
        phones = {c["id"]: c["phone"] for c in body["contacts"]}
        assert phones["rib-cybercrime"] == "166"
        assert phones["ncsa-rwcert"] == "9009"
        assert phones["rnp-emergency"] == "112"
        assert phones["mtn-rwanda"] == "100"
        assert phones["airtel-rwanda"] == "100"


def test_filter_verified_contacts_by_category():
    res = client.get("/api/v1/triage/contacts", params={"category": "mobile_money_scam", "lang": "en"})
    assert res.status_code == 200
    ids = {c["id"] for c in res.json()["contacts"]}
    assert {"rib-cybercrime", "mtn-rwanda", "airtel-rwanda"} == ids
