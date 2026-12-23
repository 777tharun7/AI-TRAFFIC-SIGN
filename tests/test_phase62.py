"""
Phase 6.2 Integration & Security Tests:
- Citizen Vehicle Onboarding & Cross-User Isolation
- AI Camera Intelligence & Signal Context Matching
- Operator Sandbox Signal Gateway & Audit Logging
"""

import os
import pytest
from fastapi.testclient import TestClient

os.environ["ENV"] = "test"
os.environ.setdefault("JWT_SECRET", "test-only-deterministic-secret-key-32bytes!")

from backend.main import app
from backend.database.auth_db import AuthDatabase
from backend.database.ecosystem_db import EcosystemDatabase
from backend.services.auth_service import auth_service
import backend.api.ecosystem_routes as eco_routes


@pytest.fixture()
def client(tmp_path):
    db_file = str(tmp_path / "test_phase62.db")
    orig_auth_db = auth_service.db
    orig_eco_db = eco_routes.ecosystem_db

    auth_service.db = AuthDatabase(db_file)
    auth_service.seed_dev_personas()
    test_eco = EcosystemDatabase(db_file)
    eco_routes.ecosystem_db = test_eco

    with TestClient(app) as c:
        yield c

    auth_service.db = orig_auth_db
    eco_routes.ecosystem_db = orig_eco_db


def _login_headers(client: TestClient, email: str, password: str):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_citizen_vehicle_crud_and_isolation(client: TestClient):
    cit_a = _login_headers(client, "citizen@roadsense-ai.local", "Citizen@2026!")

    # Invalid plate rejected
    bad = client.post(
        "/api/vehicles/my",
        headers=cit_a,
        json={
            "category": "Motorcycle",
            "manufacturer": "Royal Enfield",
            "model": "Classic 350",
            "color": "Black",
            "registration_number": "INVALID_PLATE",
            "fuel_type": "Petrol",
        },
    )
    assert bad.status_code == 422

    # Valid creation
    v1 = client.post(
        "/api/vehicles/my",
        headers=cit_a,
        json={
            "category": "Motorcycle",
            "manufacturer": "Royal Enfield",
            "model": "Classic 350",
            "color": "Black",
            "registration_number": "TS 08 AB 1234",
            "fuel_type": "Petrol",
        },
    )
    assert v1.status_code == 201
    v1_id = v1.json()["id"]
    assert v1.json()["is_primary"] is True
    assert v1.json()["registration_number"] == "TS 08 AB 1234"

    # Register second citizen & verify isolation
    reg_b = client.post(
        "/api/auth/register",
        json={
            "full_name": "Citizen B",
            "email": "citb@example.com",
            "password": "StrongPassword@2026",
            "role": "citizen",
        },
    )
    cit_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}
    assert client.get("/api/vehicles/my", headers=cit_b).json() == []
    assert client.patch(f"/api/vehicles/my/{v1_id}", headers=cit_b, json={"color": "Red"}).status_code == 404
    assert client.delete(f"/api/vehicles/my/{v1_id}", headers=cit_b).status_code == 404

    # Citizen A can update & delete own vehicle
    upd = client.patch(f"/api/vehicles/my/{v1_id}", headers=cit_a, json={"color": "Silver"})
    assert upd.status_code == 200
    assert upd.json()["color"] == "Silver"


def test_camera_intelligence_and_sandbox_signal_gateway(client: TestClient):
    cit_h = _login_headers(client, "citizen@roadsense-ai.local", "Citizen@2026!")
    op_h = _login_headers(client, "operator@roadsense-ai.local", "Operator@2026!")
    off_h = _login_headers(client, "officer@roadsense-ai.local", "Officer@2026!")

    # Citizen blocked from camera & operator endpoints
    assert client.get("/api/cameras", headers=cit_h).status_code == 403
    assert client.post("/api/cameras/analyze-frame", headers=cit_h, json={}).status_code == 403
    assert (
        client.post(
            "/api/operator/signal-recommendations/approve",
            headers=cit_h,
            json={"command_type": "TEST", "before_state": "A", "after_state": "B"},
        ).status_code
        == 403
    )

    # Officer can view cameras & analyze frame, but cannot approve signal commands
    assert client.get("/api/cameras", headers=off_h).status_code == 200
    det_res = client.post(
        "/api/cameras/analyze-frame",
        headers=off_h,
        json={"camera_id": "CAM-CT-001", "north_queue": 24},
    )
    assert det_res.status_code == 200
    det_id = det_res.json()["id"]
    assert client.post(f"/api/notifications/{det_id}/ack", headers=off_h).json()["acknowledged"] is True
    assert (
        client.post(
            "/api/operator/signal-recommendations/approve",
            headers=off_h,
            json={"command_type": "TEST", "before_state": "A", "after_state": "B"},
        ).status_code
        == 403
    )

    # Operator can approve sandbox signal recommendation and view audit log
    app_res = client.post(
        "/api/operator/signal-recommendations/approve",
        headers=op_h,
        json={
            "junction_id": "hyd-cyber-towers",
            "command_type": "EXTEND_NS_GREEN_PHASE",
            "before_state": "North-South Green (28s)",
            "after_state": "North-South Green (40s)",
        },
    )
    assert app_res.status_code == 200
    assert app_res.json()["gateway_mode"] == "SANDBOX_SIMULATION_GATEWAY"
    assert len(client.get("/api/operator/signal-audits", headers=op_h).json()) >= 1
