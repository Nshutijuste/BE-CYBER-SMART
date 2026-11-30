import time
import uuid
from datetime import timedelta
from types import SimpleNamespace

import pyotp
import pytest
from fastapi.testclient import TestClient

from app.api.deps import (
    get_attempt_repository,
    get_audit_service,
    get_breach_checker,
    get_device_repository,
    get_mfa_repository,
    get_notifier,
    get_password_hasher,
    get_refresh_repository,
    get_user_repository,
)
from app.core.config import Settings, get_settings
from app.core.tokens import TokenService
from app.main import app
from tests.fakes import (
    FakeBreachChecker,
    FakeDeviceRepository,
    FakeLoginAttemptRepository,
    FakeMfaRepository,
    FakeNotifier,
    FakePasswordHasher,
    FakeRefreshTokenRepository,
    FakeUserRepository,
)

PASSWORD = "a long enough passphrase"
EMAIL = "ann@example.com"


class RecordingAudit:
    def __init__(self) -> None:
        self.events: list[tuple[str, uuid.UUID | None, dict]] = []

    def record(self, action, *, actor_user_id=None, details=None):
        self.events.append((action, actor_user_id, details or {}))


@pytest.fixture
def env():
    e = SimpleNamespace(
        users=FakeUserRepository(),
        attempts=FakeLoginAttemptRepository(),
        refresh=FakeRefreshTokenRepository(),
        mfa=FakeMfaRepository(),
        devices=FakeDeviceRepository(),
        notifier=FakeNotifier(),
        breach=FakeBreachChecker(),
        hasher=FakePasswordHasher(),
        audit=RecordingAudit(),
    )
    app.dependency_overrides.update(
        {
            get_user_repository: lambda: e.users,
            get_attempt_repository: lambda: e.attempts,
            get_refresh_repository: lambda: e.refresh,
            get_mfa_repository: lambda: e.mfa,
            get_device_repository: lambda: e.devices,
            get_breach_checker: lambda: e.breach,
            get_notifier: lambda: e.notifier,
            get_password_hasher: lambda: e.hasher,
            get_audit_service: lambda: e.audit,
        }
    )
    yield e
    app.dependency_overrides.clear()


def new_client(ip: str = "203.0.113.5") -> TestClient:
    return TestClient(app, client=(ip, 50000))


def register(client, email=EMAIL, password=PASSWORD):
    return client.post("/api/v1/auth/register", json={"email": email, "password": password})


def login(client, email=EMAIL, password=PASSWORD):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def csrf(client) -> dict[str, str]:
    return {"X-CSRF-Token": client.cookies.get("csrf_token")}


def signed_in(env, role="subscriber"):
    """A registered, logged-in client and its user id."""
    client = new_client()
    user_id = uuid.UUID(register(client).json()["id"])
    env.users.set_role(user_id, role)
    assert login(client).status_code == 200
    return client, user_id


def turn_on_second_step(client):
    setup = client.post("/api/v1/auth/mfa/setup", headers=csrf(client))
    secret = setup.json()["secret"]
    response = client.post(
        "/api/v1/auth/mfa/confirm", json={"code": pyotp.TOTP(secret).now()}, headers=csrf(client)
    )
    assert response.status_code == 200
    return secret


# ---------------- registration ----------------
def test_register_returns_201_and_only_an_id(env):
    response = register(new_client())
    assert response.status_code == 201
    assert list(response.json()) == ["id"]


def test_register_never_returns_the_password_or_its_hash(env):
    response = register(new_client())
    assert PASSWORD not in response.text and "hashed:" not in response.text


def test_a_taken_email_gives_409_in_any_case(env):
    client = new_client()
    register(client)
    response = register(client, email="ANN@Example.com")
    assert (response.status_code, response.json()["error"]["code"]) == (409, "account_unavailable")


def test_a_short_password_gives_422_and_is_not_echoed(env):
    response = register(new_client(), password="tooshort")
    assert response.status_code == 422 and "tooshort" not in response.text


def test_a_leaked_password_gives_422(env):
    env.breach.breached.add(PASSWORD)
    response = register(new_client())
    assert (response.status_code, response.json()["error"]["code"]) == (422, "weak_password")
    assert env.users.rows == []


def test_unknown_fields_are_refused(env):
    response = new_client().post(
        "/api/v1/auth/register",
        json={"email": EMAIL, "password": PASSWORD, "role": "system_admin"},
    )
    assert response.status_code == 422


# ---------------- login and cookies ----------------
def test_login_sets_three_cookies_with_the_right_flags_and_no_token_in_the_body(env):
    client = new_client()
    register(client)
    response = login(client)
    assert response.json() == {"status": "ok", "mfa_token": None}
    cookies = {h.split("=")[0]: h for h in response.headers.get_list("set-cookie")}
    assert set(cookies) == {"access_token", "refresh_token", "csrf_token"}
    assert "HttpOnly" in cookies["access_token"] and "SameSite=lax" in cookies["access_token"]
    assert all(x in cookies["refresh_token"] for x in ("HttpOnly", "SameSite=strict", "Path=/api/v1/auth"))
    assert "HttpOnly" not in cookies["csrf_token"]


def test_wrong_password_and_unknown_account_look_exactly_the_same(env):
    client = new_client()
    register(client)
    wrong = login(client, password="wrong wrong wrong")
    unknown = login(client, email="nobody@example.com", password="wrong wrong wrong")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()
    assert "set-cookie" not in wrong.headers


def test_five_wrong_logins_are_free_and_the_sixth_must_wait(env):
    client = new_client()
    register(client)
    codes = [login(client, password="wrong wrong wrong").status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]
    blocked = login(client)  # even the RIGHT password has to wait
    assert blocked.status_code == 429
    assert blocked.headers["retry-after"] == "30"


def test_an_invented_account_is_locked_the_same_way(env):
    client = new_client()
    codes = [login(client, email="nobody@example.com", password="x" * 12).status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]


# ---------------- who is calling ----------------
def test_me_shows_the_role_and_permissions_for_a_logged_in_user(env):
    client, _ = signed_in(env)
    data = client.get("/api/v1/me").json()
    assert data["role"] == "subscriber" and data["mfa_verified"] is False
    assert "read_own_profile" in data["permissions"]


@pytest.mark.parametrize("path", ["/api/v1/me", "/api/v1/admin/ping"])
def test_protected_pages_refuse_visitors(env, path):
    response = new_client().get(path)
    assert (response.status_code, response.json()["error"]["code"]) == (401, "not_authenticated")


@pytest.mark.parametrize("path", ["/api/v1/auth/mfa/setup", "/api/v1/auth/mfa/confirm"])
def test_protected_actions_refuse_visitors_even_with_a_csrf_pair(env, path):
    response = new_client().post(
        path,
        json={"code": "123456"},
        headers={"X-CSRF-Token": "abc", "Cookie": "csrf_token=abc"},
    )
    assert response.status_code == 401


def test_a_forged_token_is_refused(env):
    response = new_client().get("/api/v1/me", headers={"Authorization": "Bearer abc.def.ghi"})
    assert response.status_code == 401


def test_an_expired_token_is_refused(env):
    _, user_id = signed_in(env)
    secret = get_settings().jwt_signing_key.get_secret_value()
    old = TokenService(secret, access_lifetime=timedelta(seconds=-5)).issue_access(user_id, mfa=False)
    response = new_client().get("/api/v1/me", headers={"Authorization": f"Bearer {old}"})
    assert response.status_code == 401


def test_a_deactivated_user_loses_access_at_once(env):
    client, user_id = signed_in(env)
    assert client.get("/api/v1/me").status_code == 200
    env.users.deactivate(user_id)
    assert client.get("/api/v1/me").status_code == 401


# ---------------- sessions ----------------
def test_refresh_needs_the_csrf_header(env):
    client, _ = signed_in(env)
    missing = client.post("/api/v1/auth/refresh")
    wrong = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": "not-the-cookie"})
    assert (missing.status_code, missing.json()["error"]["code"]) == (403, "csrf_failed")
    assert wrong.status_code == 403


def test_refresh_replaces_the_token_and_a_replay_ends_the_session(env):
    client, _ = signed_in(env)
    old_refresh, old_csrf = client.cookies.get("refresh_token"), client.cookies.get("csrf_token")
    assert client.post("/api/v1/auth/refresh", headers=csrf(client)).status_code == 200
    assert client.cookies.get("refresh_token") != old_refresh

    replay = new_client().post(
        "/api/v1/auth/refresh",
        headers={"X-CSRF-Token": old_csrf, "Cookie": f"refresh_token={old_refresh}; csrf_token={old_csrf}"},
    )
    assert (replay.status_code, replay.json()["error"]["code"]) == (401, "session_invalid")
    assert client.post("/api/v1/auth/refresh", headers=csrf(client)).status_code == 401  # new one is dead too


def test_logout_needs_csrf_and_ends_the_session(env):
    client, _ = signed_in(env)
    assert client.post("/api/v1/auth/logout").status_code == 403
    token, token_csrf = client.cookies.get("refresh_token"), client.cookies.get("csrf_token")
    assert client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": token_csrf}).status_code == 200
    after = new_client().post(
        "/api/v1/auth/refresh",
        headers={"X-CSRF-Token": token_csrf, "Cookie": f"refresh_token={token}; csrf_token={token_csrf}"},
    )
    assert after.status_code == 401


def test_a_second_device_sends_a_notice_and_the_first_does_not(env):
    client = new_client()
    register(client)
    login(client)
    assert env.notifier.notices == []
    other = new_client()
    other.post("/api/v1/auth/login", json={"email": EMAIL, "password": PASSWORD}, headers={"user-agent": "OtherPhone/2"})
    assert len(env.notifier.notices) == 1


# ---------------- roles and the second step ----------------
def test_a_subscriber_cannot_enter_the_admin_area(env):
    client, _ = signed_in(env)
    response = client.get("/api/v1/admin/ping")
    assert (response.status_code, response.json()["error"]["code"]) == (403, "forbidden")


def test_an_admin_without_the_second_step_is_stopped(env):
    client, _ = signed_in(env, role="system_admin")
    response = client.get("/api/v1/admin/ping")
    assert (response.status_code, response.json()["error"]["code"]) == (403, "mfa_required")


def test_an_analyst_cannot_use_admin_powers_even_with_the_second_step(env):
    client, _ = signed_in(env, role="analyst")
    turn_on_second_step(client)
    assert client.get("/api/v1/admin/ping").status_code == 403


def test_an_admin_with_the_second_step_gets_in_and_loses_access_when_demoted(env):
    client, user_id = signed_in(env, role="system_admin")
    turn_on_second_step(client)
    assert client.get("/api/v1/admin/ping").status_code == 200
    env.users.set_role(user_id, "subscriber")  # the very next request notices
    assert client.get("/api/v1/admin/ping").status_code == 403


def test_the_second_step_flow_from_login_to_admin_area(env):
    client, _ = signed_in(env, role="system_admin")
    secret = turn_on_second_step(client)

    fresh = new_client()
    first = login(fresh)
    assert first.json()["status"] == "mfa_required"
    assert list(fresh.cookies.keys()) == []
    token = first.json()["mfa_token"]

    bad = fresh.post("/api/v1/auth/login/mfa", json={"mfa_token": token, "code": "000000"})
    garbage = fresh.post("/api/v1/auth/login/mfa", json={"mfa_token": "x.y.z", "code": "123456"})
    assert (bad.status_code, garbage.status_code) == (401, 401)

    good = fresh.post(
        "/api/v1/auth/login/mfa",
        json={"mfa_token": token, "code": pyotp.TOTP(secret).at(time.time() + 30)},
    )
    assert good.status_code == 200
    assert fresh.get("/api/v1/admin/ping").status_code == 200
    assert fresh.get("/api/v1/me").json()["mfa_verified"] is True


def test_the_second_step_cannot_be_set_up_twice(env):
    client, _ = signed_in(env)
    turn_on_second_step(client)
    again = client.post("/api/v1/auth/mfa/setup", headers=csrf(client))
    assert (again.status_code, again.json()["error"]["code"]) == (409, "mfa_already_enabled")


def test_a_second_step_pass_is_not_a_login(env):
    client, _ = signed_in(env)
    turn_on_second_step(client)
    token = login(new_client()).json()["mfa_token"]
    assert new_client().get("/api/v1/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


# ---------------- the audit trail ----------------
def test_logins_leave_audit_entries_and_never_a_password(env):
    client = new_client()
    register(client)
    login(client, password="wrong wrong wrong")
    login(client)
    actions = [event[0] for event in env.audit.events]
    assert actions == ["login.failed", "login.password_ok", "session.started"]
    assert "wrong wrong wrong" not in str(env.audit.events) and PASSWORD not in str(env.audit.events)


def test_the_start_of_a_lockout_is_recorded_once(env):
    client = new_client()
    register(client)
    for _ in range(8):
        login(client, password="wrong wrong wrong")
    actions = [event[0] for event in env.audit.events]
    assert actions.count("login.lockout_started") == 1
    assert actions.count("login.failed") == 5


# ---------------- website access and settings ----------------
def test_only_our_own_website_may_call_the_api_with_cookies(env):
    origin = get_settings().frontend_origin
    headers = {"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"}
    allowed = new_client().options("/api/v1/auth/login", headers={"Origin": origin, **headers})
    assert allowed.headers["access-control-allow-origin"] == origin
    assert allowed.headers["access-control-allow-credentials"] == "true"
    evil = new_client().options("/api/v1/auth/login", headers={"Origin": "https://evil.example", **headers})
    assert "access-control-allow-origin" not in evil.headers


@pytest.mark.parametrize(
    ("env_name", "secure"), [("production", True), ("staging", True), ("development", False), ("test", False)]
)
def test_cookies_are_secure_everywhere_except_local_work(env_name, secure):
    settings = Settings(
        app_env=env_name,
        database_url="x",
        jwt_signing_key="x",
        hmac_secret="x",
        field_encryption_key="x",
        _env_file=None,
    )
    assert settings.cookies_secure is secure


def test_health_is_open_and_tiny():
    response = new_client().get("/api/v1/health")
    assert (response.status_code, response.json()) == (200, {"status": "ok"})
