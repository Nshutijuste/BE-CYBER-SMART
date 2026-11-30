import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
from app.db.base import Base
from app.db.models import KnownDevice, LoginAttempt, RefreshToken, Role, User
from app.repositories.device_repository import SqlDeviceRepository
from app.repositories.login_attempt_repository import SqlLoginAttemptRepository
from app.repositories.refresh_token_repository import SqlRefreshTokenRepository
from app.repositories.user_repository import SqlUserRepository

T0 = datetime(2026, 11, 20, 12, 0, 0, tzinfo=UTC)
IP = "203.0.113.7"


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    tables = [
        Role.__table__,
        User.__table__,
        LoginAttempt.__table__,
        RefreshToken.__table__,
        KnownDevice.__table__,
    ]
    Base.metadata.create_all(engine, tables=tables)
    with Session(engine) as session:
        session.add_all([Role(name="subscriber"), Role(name="analyst")])
        session.commit()
        yield session
    engine.dispose()


def add_user(db, email="ann@example.com", phone=None, role="subscriber"):
    return SqlUserRepository(db).add(email=email, phone=phone, password_hash="h", role=role)


# ---------------- users ----------------
def test_a_saved_user_can_be_found_by_email_phone_and_id(db):
    repo = SqlUserRepository(db)
    user_id = add_user(db, phone="+250781000000", role="analyst")
    by_email = repo.find_for_login(email="ann@example.com", phone=None)
    by_phone = repo.find_for_login(email=None, phone="+250781000000")
    assert by_email.id == by_phone.id == user_id
    assert (by_email.password_hash, by_email.is_active) == ("h", True)
    profile = repo.find_by_id(user_id)
    assert (profile.role, profile.is_active) == ("analyst", True)


def test_unknown_details_find_nobody(db):
    repo = SqlUserRepository(db)
    assert repo.find_for_login(email="nobody@example.com", phone=None) is None
    assert repo.find_for_login(email=None, phone=None) is None
    assert repo.find_by_id(uuid.uuid4()) is None


def test_exists_checks(db):
    repo = SqlUserRepository(db)
    add_user(db, phone="+250781000000")
    assert repo.email_exists("ann@example.com") and not repo.email_exists("bob@example.com")
    assert repo.phone_exists("+250781000000") and not repo.phone_exists("+250781999999")


def test_a_duplicate_that_slips_past_the_check_becomes_a_conflict(db):
    add_user(db)
    with pytest.raises(ConflictError):
        add_user(db)


def test_a_missing_role_is_a_server_problem_not_a_user_error(db):
    with pytest.raises(RuntimeError):
        add_user(db, role="nonexistent")


# ---------------- login attempts ----------------
def attempt(db, key="k1", ip=IP, reason="wrong_password", at=T0, success=False):
    SqlLoginAttemptRepository(db).record(
        user_id=None,
        identifier_hash=key,
        source_ip=ip,
        device_summary=None,
        success=success,
        failure_reason=None if success else reason,
        at=at,
    )


def test_only_real_failures_in_the_window_are_counted(db):
    repo = SqlLoginAttemptRepository(db)
    since = T0 - timedelta(minutes=15)
    attempt(db, at=T0 - timedelta(minutes=20))  # too old
    attempt(db, at=T0 - timedelta(minutes=2))
    attempt(db, reason="unknown_account", at=T0 - timedelta(minutes=1))
    attempt(db, reason="throttled", at=T0)  # blocked tries never count
    attempt(db, key="someone-else", at=T0)
    window = repo.failure_window("k1", since)
    assert window.count == 2
    assert window.last_at == T0 - timedelta(minutes=1)
    assert window.last_at.tzinfo is not None


def test_a_success_clears_the_count(db):
    repo = SqlLoginAttemptRepository(db)
    since = T0 - timedelta(minutes=15)
    for minute in (5, 4, 3):
        attempt(db, at=T0 - timedelta(minutes=minute))
    attempt(db, success=True, at=T0 - timedelta(minutes=2))
    attempt(db, at=T0 - timedelta(minutes=1))
    assert repo.failure_window("k1", since).count == 1


def test_an_empty_window_is_zero_with_no_time(db):
    window = SqlLoginAttemptRepository(db).failure_window("nobody", T0 - timedelta(minutes=15))
    assert (window.count, window.last_at) == (0, None)


def test_failures_are_counted_per_address(db):
    repo = SqlLoginAttemptRepository(db)
    since = T0 - timedelta(minutes=15)
    for number in range(3):
        attempt(db, key=f"account-{number}", ip="198.51.100.1")
    attempt(db, ip="198.51.100.2")
    attempt(db, ip="198.51.100.1", reason="throttled")
    assert repo.failures_from_ip("198.51.100.1", since) == 3
    assert repo.failures_from_ip("198.51.100.2", since) == 1
    assert repo.failures_from_ip("198.51.100.3", since) == 0


def test_long_values_are_cut_to_fit(db):
    SqlLoginAttemptRepository(db).record(
        user_id=None,
        identifier_hash="k1",
        source_ip="x" * 100,
        device_summary="d" * 500,
        success=False,
        failure_reason="wrong_password",
        at=T0,
    )
    row = db.query(LoginAttempt).one()
    assert len(row.source_ip) == 45 and len(row.device_summary) == 200


# ---------------- known devices ----------------
def test_only_a_new_device_of_a_returning_user_counts_as_new(db):
    repo = SqlDeviceRepository(db)
    user_id = add_user(db)
    assert repo.touch(user_id, "phone", T0) is False  # first device ever: no notice
    assert repo.touch(user_id, "phone", T0 + timedelta(hours=1)) is False
    assert repo.touch(user_id, "laptop", T0 + timedelta(hours=2)) is True


def test_a_device_seen_again_has_its_time_updated(db):
    repo = SqlDeviceRepository(db)
    user_id = add_user(db)
    repo.touch(user_id, "phone", T0)
    repo.touch(user_id, "phone", T0 + timedelta(days=1))
    row = db.query(KnownDevice).one()
    assert row.first_seen_at.replace(tzinfo=UTC) == T0
    assert row.last_seen_at.replace(tzinfo=UTC) == T0 + timedelta(days=1)


def test_devices_belong_to_one_user_each(db):
    repo = SqlDeviceRepository(db)
    ann, bob = add_user(db), add_user(db, email="bob@example.com")
    repo.touch(ann, "phone", T0)
    assert repo.touch(bob, "phone", T0) is False  # Bob's first device


# ---------------- refresh tokens ----------------
def add_token(repo, user_id, family_id, token_hash, mfa=False, days=14):
    repo.add(
        user_id=user_id,
        family_id=family_id,
        token_hash=token_hash,
        mfa_passed=mfa,
        created_at=T0,
        expires_at=T0 + timedelta(days=days),
    )


def test_a_saved_token_is_read_back_by_its_hash_only(db):
    repo = SqlRefreshTokenRepository(db)
    user_id, family = add_user(db), uuid.uuid4()
    add_token(repo, user_id, family, "hash-1", mfa=True)
    record = repo.get_by_hash("hash-1")
    assert (record.user_id, record.family_id, record.mfa_passed) == (user_id, family, True)
    assert record.expires_at == T0 + timedelta(days=14) and record.expires_at.tzinfo is not None
    assert record.revoked_at is None
    assert repo.get_by_hash("not-stored") is None


def test_revoking_a_family_keeps_the_first_time(db):
    repo = SqlRefreshTokenRepository(db)
    family = uuid.uuid4()
    add_token(repo, add_user(db), family, "hash-1")
    repo.revoke_family(family, T0 + timedelta(minutes=1))
    repo.revoke_family(family, T0 + timedelta(minutes=9))  # a second revoke changes nothing
    assert repo.get_by_hash("hash-1").revoked_at == T0 + timedelta(minutes=1)


def test_revoking_a_family_ends_only_that_family(db):
    repo = SqlRefreshTokenRepository(db)
    user_id, family, other = add_user(db), uuid.uuid4(), uuid.uuid4()
    add_token(repo, user_id, family, "a1")
    add_token(repo, user_id, family, "a2")
    add_token(repo, user_id, other, "b1")
    repo.revoke_family(family, T0 + timedelta(minutes=1))
    assert repo.get_by_hash("a1").revoked_at is not None
    assert repo.get_by_hash("a2").revoked_at is not None
    assert repo.get_by_hash("b1").revoked_at is None
