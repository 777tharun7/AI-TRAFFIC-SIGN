"""
Phase 6.3 Integration & Security Tests:
- 3D Driving Game Sessions & Completion
- Server-Authoritative Simulated e-Challan Generation & Deduplication
- Simulated Payment Status
- Emergency Ambulance Corridor Event Logging
- Strict RBAC Isolation (Citizen vs Inspector vs Operator)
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
    db_file = str(tmp_path / "test_phase63.db")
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


def test_driving_session_violation_dedup_and_rbac(client: TestClient):
    cit = _login_headers(client, "citizen@roadsense-ai.local", "Citizen@2026!")
    off = _login_headers(client, "officer@roadsense-ai.local", "Officer@2026!")
    op = _login_headers(client, "operator@roadsense-ai.local", "Operator@2026!")

    # 1. Start driving session
    sr = client.post(
        "/api/game/sessions",
        headers=cit,
        json={
            "vehicle_plate": "TS 08 AB 1234",
            "vehicle_category": "Motorcycle",
            "mode": "CITY_TRAFFIC",
        },
    )
    assert sr.status_code == 201
    session_id = sr.json()["id"]

    # 2. Report red-light violation -> creates simulated e-Challan
    vr1 = client.post(
        "/api/game/violations/report",
        headers=cit,
        json={
            "session_id": session_id,
            "vehicle_plate": "TS 08 AB 1234",
            "vehicle_category": "Motorcycle",
            "violation_type": "Red Light Jumping",
            "junction_name": "Cyber Towers X Road",
            "speed_kmh": 42,
            "speed_limit_kmh": 60,
            "signal_state": "RED",
            "dedup_key": f"{session_id}:red-light:block1",
        },
    )
    assert vr1.status_code == 201
    assert vr1.json()["deduplicated"] is False
    challan = vr1.json()["challan"]
    assert challan["fine_inr"] == 1000
    assert challan["status"] == "SIMULATED_ISSUED"
    assert challan["source"] == "DRIVING_GAME_SIMULATION"

    # 3. Duplicate report with same dedup_key -> deduplicated, no second challan
    vr2 = client.post(
        "/api/game/violations/report",
        headers=cit,
        json={
            "session_id": session_id,
            "vehicle_plate": "TS 08 AB 1234",
            "vehicle_category": "Motorcycle",
            "violation_type": "Red Light Jumping",
            "junction_name": "Cyber Towers X Road",
            "speed_kmh": 42,
            "speed_limit_kmh": 60,
            "signal_state": "RED",
            "dedup_key": f"{session_id}:red-light:block1",
        },
    )
    assert vr2.status_code == 201
    assert vr2.json()["deduplicated"] is True
    assert vr2.json()["challan"]["id"] == challan["id"]

    # 4. Citizen lists & marks simulated challan paid
    my_ch = client.get("/api/game/challans/my", headers=cit)
    assert my_ch.status_code == 200
    assert len(my_ch.json()) == 1

    pay = client.post(f"/api/game/challans/{challan['id']}/pay", headers=cit)
    assert pay.status_code == 200
    assert pay.json()["status"] == "SIMULATED_PAID"

    # 5. Complete session
    done = client.post(
        f"/api/game/sessions/{session_id}/complete",
        headers=cit,
        json={
            "distance_m": 1200,
            "avg_speed_kmh": 40,
            "signals_followed": 4,
            "violations_count": 1,
            "challans_count": 1,
            "ambulances_yielded": 1,
            "safety_score": 88,
            "xp_earned": 120,
            "duration_sec": 95,
        },
    )
    assert done.status_code == 200
    assert done.json()["safety_score"] == 88

    # 6. Emergency ambulance corridor logging
    evp = client.post(
        "/api/game/emergency/log",
        headers=cit,
        json={
            "session_id": session_id,
            "ambulance_plate": "TS 09 EM 108",
            "approach_arm": "SOUTH",
            "destination": "Apollo Hospital",
            "preemption_status": "CORRIDOR_ACTIVE",
        },
    )
    assert evp.status_code == 201

    # 7. RBAC checks
    assert client.get("/api/inspector/game-challans", headers=cit).status_code == 403
    assert client.get("/api/operator/emergency-events", headers=cit).status_code == 403
    assert client.get("/api/inspector/game-challans", headers=off).status_code == 200
    assert len(client.get("/api/inspector/game-challans", headers=off).json()) == 1
    assert client.get("/api/operator/emergency-events", headers=op).status_code == 200
    assert len(client.get("/api/operator/emergency-events", headers=op).json()) == 1
