"""
Phase 6.2 Connected Ecosystem API Routes:
- Citizen Vehicle Onboarding & Ownership-Isolated CRUD
- Camera Intelligence & Real AI Frame Analysis
- Notifications & Signal Context Matching
- Operator-Authorized Sandbox Signal Gateway & Audit Logs
"""

import re
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..database.ecosystem_db import ecosystem_db
from ..websocket.manager import ws_manager
from .auth_routes import get_current_user, require_roles

ecosystem_router = APIRouter()

PLATE_REGEX = re.compile(r"^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{1,4}$")

VALID_VEHICLE_CATEGORIES = {
    "Motorcycle",
    "Scooter",
    "Car",
    "Electric Car",
    "Electric Scooter",
    "Auto Rickshaw",
    "Electric Auto",
    "Taxi",
    "Bus",
    "Truck",
    "Other",
}


class VehicleCreateRequest(BaseModel):
    category: str = Field(..., min_length=2, max_length=40)
    manufacturer: str = Field(..., min_length=1, max_length=60)
    model: str = Field(..., min_length=1, max_length=60)
    color: str = Field(..., min_length=2, max_length=40)
    registration_number: str = Field(..., min_length=6, max_length=20)
    fuel_type: str = Field(default="Petrol", max_length=30)
    photo_data_url: Optional[str] = Field(default="", max_length=500000)
    is_primary: Optional[bool] = False


class VehicleUpdateRequest(BaseModel):
    category: Optional[str] = Field(default=None, min_length=2, max_length=40)
    manufacturer: Optional[str] = Field(default=None, min_length=1, max_length=60)
    model: Optional[str] = Field(default=None, min_length=1, max_length=60)
    color: Optional[str] = Field(default=None, min_length=2, max_length=40)
    registration_number: Optional[str] = Field(default=None, min_length=6, max_length=20)
    fuel_type: Optional[str] = Field(default=None, max_length=30)
    photo_data_url: Optional[str] = Field(default=None, max_length=500000)


class AnalyzeFrameRequest(BaseModel):
    camera_id: str = Field(default="CAM-CT-001")
    junction_id: str = Field(default="hyd-cyber-towers")
    image_base64: Optional[str] = None
    signal_phase: str = Field(default="NORTH_SOUTH_GREEN")
    north_queue: int = Field(default=24, ge=0, le=200)
    south_queue: int = Field(default=12, ge=0, le=200)
    east_queue: int = Field(default=8, ge=0, le=200)
    west_queue: int = Field(default=10, ge=0, le=200)


class ApproveSignalRequest(BaseModel):
    junction_id: str = Field(default="hyd-cyber-towers")
    command_type: str = Field(..., min_length=3, max_length=80)
    before_state: str = Field(..., min_length=2, max_length=120)
    after_state: str = Field(..., min_length=2, max_length=120)


def _normalize_plate(raw: str) -> str:
    cleaned = re.sub(r"\s+", " ", raw.strip().upper())
    if not PLATE_REGEX.match(cleaned):
        raise HTTPException(
            status_code=422,
            detail="Invalid registration number format (expected e.g. TS 08 AB 1234 or TG09EA4412)",
        )
    return cleaned


# ----------------- CITIZEN VEHICLES (STRICT OWNERSHIP) -----------------

@ecosystem_router.get("/vehicles/my")
async def list_my_vehicles(current_user: dict = Depends(get_current_user)):
    return ecosystem_db.list_user_vehicles(current_user["id"])


@ecosystem_router.post("/vehicles/my", status_code=status.HTTP_201_CREATED)
async def create_my_vehicle(
    req: VehicleCreateRequest,
    current_user: dict = Depends(get_current_user),
):
    if req.category not in VALID_VEHICLE_CATEGORIES:
        raise HTTPException(status_code=422, detail="Unsupported vehicle category")
    plate = _normalize_plate(req.registration_number)
    created = ecosystem_db.create_vehicle(
        {
            "id": f"veh-{uuid.uuid4().hex[:10]}",
            "user_id": current_user["id"],
            "category": req.category,
            "manufacturer": req.manufacturer.strip(),
            "model": req.model.strip(),
            "color": req.color.strip(),
            "registration_number": plate,
            "fuel_type": req.fuel_type.strip(),
            "photo_data_url": req.photo_data_url or "",
            "is_primary": bool(req.is_primary),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    return created


@ecosystem_router.patch("/vehicles/my/{vehicle_id}")
async def update_my_vehicle(
    vehicle_id: str,
    req: VehicleUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    if req.category is not None and req.category not in VALID_VEHICLE_CATEGORIES:
        raise HTTPException(status_code=422, detail="Unsupported vehicle category")
    fields = req.model_dump(exclude_none=True)
    if "registration_number" in fields:
        fields["registration_number"] = _normalize_plate(fields["registration_number"])
    updated = ecosystem_db.update_vehicle(vehicle_id, current_user["id"], fields)
    if not updated:
        raise HTTPException(status_code=404, detail="Vehicle not found for current user")
    return updated


@ecosystem_router.post("/vehicles/my/{vehicle_id}/primary")
async def set_my_primary_vehicle(
    vehicle_id: str,
    current_user: dict = Depends(get_current_user),
):
    updated = ecosystem_db.set_primary_vehicle(vehicle_id, current_user["id"])
    if not updated:
        raise HTTPException(status_code=404, detail="Vehicle not found for current user")
    return updated


@ecosystem_router.delete("/vehicles/my/{vehicle_id}")
async def delete_my_vehicle(
    vehicle_id: str,
    current_user: dict = Depends(get_current_user),
):
    deleted = ecosystem_db.delete_vehicle(vehicle_id, current_user["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Vehicle not found for current user")
    return {"status": "deleted", "id": vehicle_id}


# ----------------- AI CAMERA INTELLIGENCE & NOTIFICATIONS -----------------

@ecosystem_router.get("/cameras")
async def list_cameras(
    current_user: dict = Depends(require_roles("operator", "officer", "admin")),
):
    return ecosystem_db.list_cameras()


@ecosystem_router.post("/cameras/analyze-frame")
async def analyze_camera_frame(
    req: AnalyzeFrameRequest,
    current_user: dict = Depends(require_roles("operator", "officer", "admin")),
):
    from .routes import detector

    now = datetime.now(timezone.utc).isoformat()
    detected_label = "High vehicle density detected (Simulated Feed)"
    confidence = 0.89

    if req.image_base64:
        res = detector.classify_roi(req.image_base64)
        if "primary" in res:
            detected_label = f"Sign/Object: {res['primary'].get('name', 'Traffic Object')}"
            confidence = float(res["primary"].get("confidence", 0.85))

    max_q = max(req.north_queue, req.south_queue, req.east_queue, req.west_queue)
    if max_q >= 20:
        event_cat = "High Traffic Density & Queue Buildup"
        severity = "HIGH"
        rec_action = "Evaluate extending next North-South green phase by +12s"
    elif req.image_base64:
        event_cat = detected_label
        severity = "MEDIUM"
        rec_action = "Match detection against active signal phase & log to corridor"
    else:
        event_cat = "Normal Corridor Flow"
        severity = "LOW"
        rec_action = "Maintain AI_ADAPTIVE nominal timing"

    det = ecosystem_db.record_detection(
        {
            "id": f"det-{uuid.uuid4().hex[:10]}",
            "camera_id": req.camera_id,
            "junction_id": req.junction_id,
            "event_category": event_cat,
            "confidence": round(confidence, 3),
            "vehicle_info": f"N:{req.north_queue} S:{req.south_queue} E:{req.east_queue} W:{req.west_queue}",
            "signal_phase": req.signal_phase,
            "recommended_action": rec_action,
            "severity": severity,
            "created_at": now,
        }
    )

    await ws_manager.broadcast_channel(
        "ecosystem",
        {
            "type": "camera.detection",
            "payload": det,
        },
    )
    await ws_manager.broadcast_channel(
        "ecosystem",
        {
            "type": "notification.created",
            "payload": det,
        },
    )
    return det


@ecosystem_router.get("/notifications")
async def list_notifications(
    current_user: dict = Depends(require_roles("operator", "officer", "admin")),
):
    return ecosystem_db.list_detections(limit=25)


@ecosystem_router.post("/notifications/{det_id}/ack")
async def acknowledge_notification(
    det_id: str,
    current_user: dict = Depends(require_roles("operator", "officer", "admin")),
):
    updated = ecosystem_db.acknowledge_detection(det_id, current_user["id"])
    if not updated:
        raise HTTPException(status_code=404, detail="Notification not found")
    await ws_manager.broadcast_channel(
        "ecosystem",
        {
            "type": "notification.acknowledged",
            "payload": updated,
        },
    )
    return updated


# ----------------- OPERATOR SANDBOX SIGNAL GATEWAY -----------------

@ecosystem_router.post("/operator/signal-recommendations/approve")
async def approve_signal_recommendation(
    req: ApproveSignalRequest,
    current_user: dict = Depends(require_roles("operator", "admin")),
):
    audit = ecosystem_db.record_signal_audit(
        {
            "id": f"sig-{uuid.uuid4().hex[:10]}",
            "junction_id": req.junction_id,
            "operator_id": current_user["id"],
            "operator_name": current_user["full_name"],
            "command_type": req.command_type,
            "before_state": req.before_state,
            "after_state": req.after_state,
            "gateway_mode": "SANDBOX_SIMULATION_GATEWAY",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    await ws_manager.broadcast_channel(
        "ecosystem",
        {
            "type": "signal.state.updated",
            "payload": audit,
        },
    )
    return audit


@ecosystem_router.get("/operator/signal-audits")
async def list_signal_audits(
    current_user: dict = Depends(require_roles("operator", "admin")),
):
    return ecosystem_db.list_signal_audits(limit=25)


# ----------------- PHASE 6.3: 3D DRIVING GAME, e-CHALLANS & AMBULANCE CORRIDOR -----------------

class StartGameSessionRequest(BaseModel):
    vehicle_id: Optional[str] = None
    vehicle_plate: str = Field(..., min_length=3, max_length=24)
    vehicle_category: str = Field(default="Car", max_length=40)
    mode: str = Field(default="CITY_TRAFFIC", max_length=40)


class CompleteGameSessionRequest(BaseModel):
    distance_m: float = Field(default=0, ge=0)
    avg_speed_kmh: float = Field(default=0, ge=0, le=300)
    signals_followed: int = Field(default=0, ge=0)
    violations_count: int = Field(default=0, ge=0)
    challans_count: int = Field(default=0, ge=0)
    ambulances_yielded: int = Field(default=0, ge=0)
    safety_score: int = Field(default=100, ge=0, le=100)
    xp_earned: int = Field(default=0, ge=0)
    duration_sec: int = Field(default=0, ge=0)


class ReportGameViolationRequest(BaseModel):
    session_id: str = Field(..., min_length=3, max_length=80)
    vehicle_id: Optional[str] = None
    vehicle_plate: str = Field(..., min_length=3, max_length=24)
    vehicle_category: str = Field(default="Car", max_length=40)
    violation_type: str = Field(..., min_length=3, max_length=80)
    junction_name: str = Field(default="Cyber Towers X Road", max_length=100)
    speed_kmh: float = Field(default=0, ge=0, le=300)
    speed_limit_kmh: float = Field(default=60, ge=0, le=200)
    signal_state: str = Field(default="RED", max_length=30)
    evidence_note: str = Field(default="", max_length=240)
    dedup_key: str = Field(..., min_length=4, max_length=120)


class EmergencyCorridorEventRequest(BaseModel):
    session_id: Optional[str] = None
    ambulance_plate: str = Field(default="TS 09 EM 108", max_length=30)
    approach_arm: str = Field(default="SOUTH", max_length=20)
    destination: str = Field(default="Apollo Hospital Jubilee Hills", max_length=120)
    preemption_status: str = Field(default="CORRIDOR_ACTIVE", max_length=40)


# Server-authoritative fine schedule (simulated e-Challan amounts)
SIMULATED_FINE_RULES = {
    "Red Light Jumping": (1000, "Section 184 / 177 MVA 2019"),
    "Overspeeding": (1400, "Section 183 / 184 MVA 2019"),
    "Wrong-Side Driving": (1100, "Section 119 / 177 MVA 2019"),
    "Stop-Line Crossing": (200, "Section 177 MVA 2019"),
    "Failure to Yield to Ambulance": (10000, "Section 194E MVA 2019"),
    "Illegal Lane Change": (500, "Section 177 MVA 2019"),
}


@ecosystem_router.post("/game/sessions", status_code=status.HTTP_201_CREATED)
async def start_game_session(
    req: StartGameSessionRequest,
    current_user: dict = Depends(get_current_user),
):
    session = ecosystem_db.create_driving_session(
        {
            "id": f"drv-{uuid.uuid4().hex[:10]}",
            "user_id": current_user["id"],
            "vehicle_id": req.vehicle_id,
            "vehicle_plate": req.vehicle_plate.strip().upper(),
            "vehicle_category": req.vehicle_category.strip(),
            "mode": req.mode.strip().upper(),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    return session


@ecosystem_router.post("/game/sessions/{session_id}/complete")
async def complete_game_session(
    session_id: str,
    req: CompleteGameSessionRequest,
    current_user: dict = Depends(get_current_user),
):
    updated = ecosystem_db.complete_driving_session(
        session_id,
        current_user["id"],
        {
            **req.model_dump(),
            "completed_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Driving session not found")
    return updated


@ecosystem_router.get("/game/sessions/my")
async def list_my_game_sessions(current_user: dict = Depends(get_current_user)):
    return ecosystem_db.list_user_driving_sessions(current_user["id"])


@ecosystem_router.post("/game/violations/report", status_code=status.HTTP_201_CREATED)
async def report_game_violation(
    req: ReportGameViolationRequest,
    current_user: dict = Depends(get_current_user),
):
    # Server-authoritative fine lookup
    fine_inr, mv_act = SIMULATED_FINE_RULES.get(
        req.violation_type, (500, "Section 177 MVA 2019 (Simulated)")
    )
    challan_id = f"SIM-TS-{uuid.uuid4().hex[:6].upper()}"
    challan, created = ecosystem_db.create_simulated_challan(
        {
            "id": challan_id,
            "session_id": req.session_id,
            "user_id": current_user["id"],
            "vehicle_id": req.vehicle_id,
            "vehicle_plate": req.vehicle_plate.strip().upper(),
            "vehicle_category": req.vehicle_category.strip(),
            "violation_type": req.violation_type,
            "mv_act_section": mv_act,
            "fine_inr": fine_inr,
            "junction_name": req.junction_name,
            "speed_kmh": req.speed_kmh,
            "speed_limit_kmh": req.speed_limit_kmh,
            "signal_state": req.signal_state,
            "evidence_note": req.evidence_note or f"Simulated detection at {req.junction_name}",
            "dedup_key": f"{current_user['id']}:{req.dedup_key}",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    if created:
        await ws_manager.broadcast_channel(
            "ecosystem",
            {
                "type": "game.challan.created",
                "payload": challan,
            },
        )
    return {"challan": challan, "deduplicated": not created}


@ecosystem_router.get("/game/challans/my")
async def list_my_simulated_challans(current_user: dict = Depends(get_current_user)):
    return ecosystem_db.list_user_simulated_challans(current_user["id"])


@ecosystem_router.post("/game/challans/{challan_id}/pay")
async def pay_my_simulated_challan(
    challan_id: str,
    current_user: dict = Depends(get_current_user),
):
    updated = ecosystem_db.pay_user_simulated_challan(challan_id, current_user["id"])
    if not updated:
        raise HTTPException(status_code=404, detail="Simulated challan not found")
    return updated


@ecosystem_router.get("/inspector/game-challans")
async def list_game_challans_for_inspector(
    current_user: dict = Depends(require_roles("officer", "admin")),
):
    return ecosystem_db.list_all_simulated_challans(limit=100)


class ChallanAppealRequest(BaseModel):
    reason: str = Field(..., min_length=5, max_length=600)
    proof: str = Field(default="", max_length=500)


class CIReviewRequest(BaseModel):
    decision: str = Field(..., pattern="^(APPROVE|HOLD|WAIVE)$")
    remarks: str = Field(default="", max_length=400)


@ecosystem_router.post("/game/challans/{challan_id}/appeal")
async def submit_citizen_challan_appeal(
    challan_id: str,
    req: ChallanAppealRequest,
    current_user: dict = Depends(get_current_user),
):
    updated = ecosystem_db.submit_challan_appeal(
        challan_id, current_user["id"], req.reason, req.proof
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Challan notice not found")
    await ws_manager.broadcast_channel(
        "ecosystem",
        {
            "type": "challan.appeal.submitted",
            "payload": updated,
        },
    )
    return updated


@ecosystem_router.get("/inspector/challans/stats")
async def get_inspector_challan_stats(
    current_user: dict = Depends(require_roles("officer", "admin")),
):
    return ecosystem_db.get_ci_challan_stats()


@ecosystem_router.post("/inspector/challans/{challan_id}/review")
async def review_challan_by_ci(
    challan_id: str,
    req: CIReviewRequest,
    current_user: dict = Depends(require_roles("officer", "admin")),
):
    updated = ecosystem_db.ci_review_challan(
        challan_id, current_user["full_name"], req.decision, req.remarks
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Challan notice not found")
    await ws_manager.broadcast_channel(
        "ecosystem",
        {
            "type": "challan.review.updated",
            "payload": updated,
        },
    )
    return updated


@ecosystem_router.post("/game/emergency/log", status_code=status.HTTP_201_CREATED)
async def log_emergency_corridor_event(
    req: EmergencyCorridorEventRequest,
    current_user: dict = Depends(get_current_user),
):
    event = ecosystem_db.record_emergency_event(
        {
            "id": f"evp-{uuid.uuid4().hex[:8]}",
            "session_id": req.session_id,
            "user_id": current_user["id"],
            "ambulance_plate": req.ambulance_plate,
            "approach_arm": req.approach_arm.upper(),
            "destination": req.destination,
            "preemption_status": req.preemption_status.upper(),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "cleared_at": datetime.now(timezone.utc).isoformat() if req.preemption_status.upper() == "CLEARED" else None,
        }
    )
    await ws_manager.broadcast_channel(
        "ecosystem",
        {
            "type": "emergency.corridor.updated",
            "payload": event,
        },
    )
    return event


@ecosystem_router.get("/operator/emergency-events")
async def list_emergency_corridor_events(
    current_user: dict = Depends(require_roles("operator", "admin")),
):
    return ecosystem_db.list_emergency_events(limit=30)
