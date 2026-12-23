"""
Isolated Security & Integration Tests for RoadSense AI Phase 6 Authentication.
Uses an isolated temporary SQLite database via monkeypatch.
"""

import os
import tempfile
import pytest
from fastapi.testclient import TestClient

# Force test environment before importing app
os.environ["ENV"] = "test"
os.environ.setdefault("JWT_SECRET", "test-only-deterministic-secret-key-32bytes!")

from backend.main import app
from backend.services.auth_service import AuthService, auth_service
from backend.database.auth_db import AuthDatabase


@pytest.fixture()
def client(tmp_path):
    """Creates an isolated AuthDatabase per test and mounts it onto auth_service."""
    db_file = str(tmp_path / "test_auth.db")
    orig_db = auth_service.db
    auth_service.db = AuthDatabase(db_file)
    auth_service.seed_dev_personas()
    with TestClient(app) as c:
        yield c
    auth_service.db = orig_db


def _assert_no_hash_leaked(payload):
    raw = str(payload)
    assert "password_hash" not in raw
    assert "$argon2" not in raw
    assert "token_hash" not in raw


def test_1_register_success(client: TestClient):
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Aarav Reddy",
            "email": "aarav.reddy@example.com",
            "password": "StrongPassword@2026",
            "role": "citizen",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["access_token"]
    assert data["user"]["email"] == "aarav.reddy@example.com"
    assert data["user"]["role"] == "citizen"
    assert data["user"]["avatar_initials"] == "AR"
    assert "rs_refresh" in res.cookies
    assert "rs_csrf" in res.cookies
    _assert_no_hash_leaked(data)


def test_2_duplicate_email_returns_409(client: TestClient):
    payload = {
        "full_name": "Dup User",
        "email": "dup@example.com",
        "password": "StrongPassword@2026",
    }
    assert client.post("/api/auth/register", json=payload).status_code == 201
    res2 = client.post("/api/auth/register", json=payload)
    assert res2.status_code == 409


def test_3_and_4_login_and_argon2_hash_verification(client: TestClient):
    client.post(
        "/api/auth/register",
        json={
            "full_name": "Kiran Rao",
            "email": "kiran@example.com",
            "password": "MySecretPassword#99",
        },
    )
    row = auth_service.db.get_user_by_email("kiran@example.com")
    assert row is not None
    assert row["password_hash"].startswith("$argon2id$")
    assert AuthService.verify_password("MySecretPassword#99", row["password_hash"]) is True

    login_res = client.post(
        "/api/auth/login",
        json={"email": "kiran@example.com", "password": "MySecretPassword#99"},
    )
    assert login_res.status_code == 200
    data = login_res.json()
    assert data["access_token"]
    assert "rs_refresh" in login_res.cookies
    assert "rs_csrf" in login_res.cookies
    _assert_no_hash_leaked(data)


def test_5_incorrect_password_returns_401(client: TestClient):
    res = client.post(
        "/api/auth/login",
        json={"email": "citizen@roadsense-ai.local", "password": "WrongPassword123"},
    )
    assert res.status_code == 401


def test_6_protected_me_without_token_returns_401(client: TestClient):
    res = client.get("/api/auth/me")
    assert res.status_code == 401


def test_7_and_8_refresh_csrf_validation(client: TestClient):
    login_res = client.post(
        "/api/auth/login",
        json={"email": "citizen@roadsense-ai.local", "password": "Citizen@2026!"},
    )
    assert login_res.status_code == 200

    # Missing CSRF header -> 403
    res_missing = client.post("/api/auth/refresh")
    assert res_missing.status_code == 403

    # Mismatched CSRF header -> 403
    res_mismatch = client.post(
        "/api/auth/refresh",
        headers={"X-CSRF-Token": "wrong-csrf-token"},
    )
    assert res_mismatch.status_code == 403


def test_9_10_11_refresh_rotation_and_replay_revokes_all_sessions(client: TestClient):
    login_res = client.post(
        "/api/auth/login",
        json={"email": "operator@roadsense-ai.local", "password": "Operator@2026!"},
    )
    assert login_res.status_code == 200
    old_refresh = login_res.cookies.get("rs_refresh")
    old_csrf = login_res.cookies.get("rs_csrf")

    # Rotate once -> succeeds
    rot1 = client.post("/api/auth/refresh", headers={"X-CSRF-Token": old_csrf})
    assert rot1.status_code == 200
    new_refresh = rot1.cookies.get("rs_refresh")
    new_csrf = rot1.cookies.get("rs_csrf")
    assert new_refresh and new_refresh != old_refresh
    _assert_no_hash_leaked(rot1.json())

    # Replay old refresh token -> 401 AND revokes all sessions for this user
    client.cookies.clear()
    client.cookies.set("rs_refresh", old_refresh)
    client.cookies.set("rs_csrf", old_csrf)
    replay_res = client.post("/api/auth/refresh", headers={"X-CSRF-Token": old_csrf})
    assert replay_res.status_code == 401

    # Now even the newer rotated token must be revoked!
    client.cookies.clear()
    client.cookies.set("rs_refresh", new_refresh)
    client.cookies.set("rs_csrf", new_csrf)
    after_replay = client.post("/api/auth/refresh", headers={"X-CSRF-Token": new_csrf})
    assert after_replay.status_code == 401


def test_12_and_13_logout_revokes_and_clears_cookies(client: TestClient):
    login_res = client.post(
        "/api/auth/login",
        json={"email": "officer@roadsense-ai.local", "password": "Officer@2026!"},
    )
    csrf = login_res.cookies.get("rs_csrf")
    old_refresh = login_res.cookies.get("rs_refresh")

    out = client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})
    assert out.status_code == 200
    set_cookie_header = str(out.headers.get_list("set-cookie"))
    assert "rs_refresh" in set_cookie_header

    # Attempt refresh with revoked token
    client.cookies.set("rs_refresh", old_refresh)
    client.cookies.set("rs_csrf", csrf)
    assert client.post("/api/auth/refresh", headers={"X-CSRF-Token": csrf}).status_code == 401


def test_14_and_15_profile_update_and_validation(client: TestClient):
    login_res = client.post(
        "/api/auth/login",
        json={"email": "citizen@roadsense-ai.local", "password": "Citizen@2026!"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Valid update
    upd = client.patch(
        "/api/profile/me",
        headers=headers,
        json={
            "full_name": "Devanboina Tharun Kumar",
            "organization": "RoadSense Mobility",
            "badge_or_vehicle": "TG09EA9999",
            "preferred_junction": "hyd-jubilee-checkpost",
        },
    )
    assert upd.status_code == 200
    body = upd.json()
    assert body["full_name"] == "Devanboina Tharun Kumar"
    assert body["preferred_junction"] == "hyd-jubilee-checkpost"
    _assert_no_hash_leaked(body)

    # Invalid junction rejected
    bad_upd = client.patch(
        "/api/profile/me",
        headers=headers,
        json={"preferred_junction": "invalid-junction-id"},
    )
    assert bad_upd.status_code == 422

    # Activity endpoint never leaks hashes
    act = client.get("/api/profile/activity", headers=headers)
    assert act.status_code == 200
    assert act.json()["active_session_count"] >= 1
    _assert_no_hash_leaked(act.json())


def test_16_and_17_password_change_validation_and_no_hash_leak(client: TestClient):
    login_res = client.post(
        "/api/auth/login",
        json={"email": "admin@roadsense-ai.local", "password": "Admin@2026!"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Wrong current password -> 401
    bad_pw = client.post(
        "/api/profile/change-password",
        headers=headers,
        json={"current_password": "WrongPassword!", "new_password": "NewStrongPassword@99"},
    )
    assert bad_pw.status_code == 401

    # Valid password change -> 200
    ok_pw = client.post(
        "/api/profile/change-password",
        headers=headers,
        json={"current_password": "Admin@2026!", "new_password": "NewStrongPassword@99"},
    )
    assert ok_pw.status_code == 200
    _assert_no_hash_leaked(ok_pw.json())

    # Old password fails, new password succeeds
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "admin@roadsense-ai.local", "password": "Admin@2026!"},
        ).status_code
        == 401
    )
    new_login = client.post(
        "/api/auth/login",
        json={"email": "admin@roadsense-ai.local", "password": "NewStrongPassword@99"},
    )
    assert new_login.status_code == 200
    _assert_no_hash_leaked(new_login.json())


def test_18_rbac_backend_portal_isolation(client: TestClient):
    # Helper to login and get bearer header
    def auth_headers(email: str, password: str):
        r = client.post("/api/auth/login", json={"email": email, "password": password})
        assert r.status_code == 200
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    cit_h = auth_headers("citizen@roadsense-ai.local", "Citizen@2026!")
    op_h = auth_headers("operator@roadsense-ai.local", "Operator@2026!")
    off_h = auth_headers("officer@roadsense-ai.local", "Officer@2026!")
    adm_h = auth_headers("admin@roadsense-ai.local", "Admin@2026!")

    # Citizen allowed on /citizen/summary, forbidden (403) on operator/inspector/admin
    assert client.get("/api/citizen/summary", headers=cit_h).status_code == 200
    assert client.get("/api/operator/overview", headers=cit_h).status_code == 403
    assert client.get("/api/inspector/violations", headers=cit_h).status_code == 403
    assert client.get("/api/admin/users", headers=cit_h).status_code == 403

    # Operator allowed on /operator/overview, forbidden on inspector/admin
    assert client.get("/api/operator/overview", headers=op_h).status_code == 200
    assert client.get("/api/inspector/violations", headers=op_h).status_code == 403
    assert client.get("/api/admin/users", headers=op_h).status_code == 403

    # Officer allowed on /inspector/violations, forbidden on admin
    assert client.get("/api/inspector/violations", headers=off_h).status_code == 200
    assert client.get("/api/admin/users", headers=off_h).status_code == 403

    # Admin allowed on /admin/users and /admin/audit
    users_res = client.get("/api/admin/users", headers=adm_h)
    assert users_res.status_code == 200
    _assert_no_hash_leaked(users_res.json())
    assert client.get("/api/admin/audit", headers=adm_h).status_code == 200

    # Self-registering as admin is forbidden (403)
    reg_admin = client.post(
        "/api/auth/register",
        json={
            "full_name": "Rogue Admin",
            "email": "rogue@example.com",
            "password": "StrongPassword@2026",
            "role": "admin",
        },
    )
    assert reg_admin.status_code == 403
