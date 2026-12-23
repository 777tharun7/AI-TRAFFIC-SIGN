"""
SQLite Persistence Layer for RoadSense AI Phase 6.2 Ecosystem:
- citizen_vehicles (strictly scoped by user_id)
- camera_sources
- camera_detections & real-time notifications
- signal_command_audits (sandbox simulation gateway audit log)
"""

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from ..core.config import settings


class EcosystemDatabase:
    def __init__(self, db_path: Optional[str] = None):
        self.db_path = db_path or settings.AUTH_DB_PATH
        self._init_schema()
        self._seed_cameras()

    @contextmanager
    def connection(self):
        conn = sqlite3.connect(self.db_path, timeout=10.0, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        try:
            yield conn
        finally:
            conn.close()

    def _init_schema(self):
        with self.connection() as conn:
            conn.execute("BEGIN;")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS citizen_vehicles (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    category TEXT NOT NULL,
                    manufacturer TEXT NOT NULL,
                    model TEXT NOT NULL,
                    color TEXT NOT NULL,
                    registration_number TEXT NOT NULL,
                    fuel_type TEXT NOT NULL,
                    photo_data_url TEXT DEFAULT '',
                    is_primary INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_cv_user ON citizen_vehicles(user_id);")

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS camera_sources (
                    id TEXT PRIMARY KEY,
                    junction_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    camera_type TEXT NOT NULL,
                    status TEXT NOT NULL,
                    last_detection_at TEXT,
                    model_status TEXT NOT NULL DEFAULT 'YOLOv8/CNN_READY'
                );
                """
            )

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS camera_detections (
                    id TEXT PRIMARY KEY,
                    camera_id TEXT NOT NULL,
                    junction_id TEXT NOT NULL,
                    event_category TEXT NOT NULL,
                    confidence REAL NOT NULL,
                    vehicle_info TEXT DEFAULT '',
                    signal_phase TEXT NOT NULL,
                    recommended_action TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    acknowledged INTEGER NOT NULL DEFAULT 0,
                    acknowledged_by TEXT,
                    created_at TEXT NOT NULL
                );
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_cd_created ON camera_detections(created_at DESC);")

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS signal_command_audits (
                    id TEXT PRIMARY KEY,
                    junction_id TEXT NOT NULL,
                    operator_id TEXT NOT NULL,
                    operator_name TEXT NOT NULL,
                    command_type TEXT NOT NULL,
                    before_state TEXT NOT NULL,
                    after_state TEXT NOT NULL,
                    gateway_mode TEXT NOT NULL DEFAULT 'SANDBOX_SIMULATION_GATEWAY',
                    created_at TEXT NOT NULL
                );
                """
            )

            # -------- Phase 6.3: 3D Driving Game, Simulated e-Challans & Emergency Corridor --------
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS driving_sessions (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    vehicle_id TEXT,
                    vehicle_plate TEXT NOT NULL,
                    vehicle_category TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    distance_m REAL NOT NULL DEFAULT 0,
                    avg_speed_kmh REAL NOT NULL DEFAULT 0,
                    signals_followed INTEGER NOT NULL DEFAULT 0,
                    violations_count INTEGER NOT NULL DEFAULT 0,
                    challans_count INTEGER NOT NULL DEFAULT 0,
                    ambulances_yielded INTEGER NOT NULL DEFAULT 0,
                    safety_score INTEGER NOT NULL DEFAULT 100,
                    xp_earned INTEGER NOT NULL DEFAULT 0,
                    duration_sec INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    completed_at TEXT
                );
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_ds_user ON driving_sessions(user_id, created_at DESC);")

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS simulated_challans (
                    id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    user_id TEXT NOT NULL,
                    vehicle_id TEXT,
                    vehicle_plate TEXT NOT NULL,
                    vehicle_category TEXT NOT NULL,
                    violation_type TEXT NOT NULL,
                    mv_act_section TEXT NOT NULL,
                    fine_inr INTEGER NOT NULL,
                    junction_name TEXT NOT NULL,
                    speed_kmh REAL DEFAULT 0,
                    speed_limit_kmh REAL DEFAULT 0,
                    signal_state TEXT DEFAULT 'N/A',
                    evidence_note TEXT DEFAULT '',
                    dedup_key TEXT NOT NULL UNIQUE,
                    status TEXT NOT NULL DEFAULT 'SIMULATED_ISSUED',
                    source TEXT NOT NULL DEFAULT 'DRIVING_GAME_SIMULATION',
                    created_at TEXT NOT NULL
                );
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_sc_user ON simulated_challans(user_id, created_at DESC);")

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS emergency_corridor_events (
                    id TEXT PRIMARY KEY,
                    session_id TEXT,
                    user_id TEXT,
                    ambulance_plate TEXT NOT NULL,
                    approach_arm TEXT NOT NULL,
                    destination TEXT NOT NULL,
                    preemption_status TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    cleared_at TEXT
                );
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_ece_created ON emergency_corridor_events(created_at DESC);")

            # Idempotent migration for CI Verification, 24h Emergency Appeal & Email Notice Preview
            existing_cols = {
                row["name"] for row in conn.execute("PRAGMA table_info(simulated_challans);").fetchall()
            }
            migrations = [
                ("review_status", "TEXT NOT NULL DEFAULT 'PENDING_CI_REVIEW'"),
                ("appeal_deadline_at", "TEXT DEFAULT ''"),
                ("appeal_reason", "TEXT DEFAULT ''"),
                ("appeal_proof", "TEXT DEFAULT ''"),
                ("appeal_submitted_at", "TEXT DEFAULT ''"),
                ("ci_reviewer_name", "TEXT DEFAULT ''"),
                ("ci_remarks", "TEXT DEFAULT ''"),
                ("ci_reviewed_at", "TEXT DEFAULT ''"),
                ("email_notice_sent", "INTEGER NOT NULL DEFAULT 1"),
            ]
            for col_name, col_def in migrations:
                if col_name not in existing_cols:
                    conn.execute(f"ALTER TABLE simulated_challans ADD COLUMN {col_name} {col_def};")
            conn.execute("COMMIT;")

    def _seed_cameras(self):
        now = datetime.now(timezone.utc).isoformat()
        seeds = [
            ("CAM-CT-001", "hyd-cyber-towers", "Cyber Towers North Fixed CCTV", "Fixed Surveillance", "ONLINE", now),
            ("CAM-CT-002", "hyd-cyber-towers", "Cyber Towers ANPR Gantry East", "Roadside CCTV", "ONLINE", now),
            ("CAM-JH-001", "hyd-jubilee-checkpost", "Jubilee Check Post Workzone Cam", "Roadside CCTV", "ONLINE", now),
            ("CAM-DASH-01", "hyd-cyber-towers", "Connected Patrol Dashcam #01", "Vehicle Dashcam", "SIMULATED", now),
        ]
        with self.connection() as conn:
            conn.execute("BEGIN;")
            for cam in seeds:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO camera_sources
                    (id, junction_id, name, camera_type, status, last_detection_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    cam,
                )
            conn.execute("COMMIT;")

    # -------- Citizen Vehicles --------
    def list_user_vehicles(self, user_id: str) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT * FROM citizen_vehicles WHERE user_id = ? ORDER BY is_primary DESC, created_at DESC",
                (user_id,),
            ).fetchall()
            return [{**dict(r), "is_primary": bool(r["is_primary"])} for r in rows]

    def get_vehicle_for_user(self, vehicle_id: str, user_id: str) -> Optional[Dict[str, Any]]:
        with self.connection() as conn:
            row = conn.execute(
                "SELECT * FROM citizen_vehicles WHERE id = ? AND user_id = ?",
                (vehicle_id, user_id),
            ).fetchone()
            return {**dict(row), "is_primary": bool(row["is_primary"])} if row else None

    def create_vehicle(self, data: Dict[str, Any]) -> Dict[str, Any]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            existing_count = conn.execute(
                "SELECT COUNT(*) AS cnt FROM citizen_vehicles WHERE user_id = ?",
                (data["user_id"],),
            ).fetchone()["cnt"]
            is_prim = 1 if (data.get("is_primary") or existing_count == 0) else 0
            if is_prim:
                conn.execute("UPDATE citizen_vehicles SET is_primary = 0 WHERE user_id = ?", (data["user_id"],))
            conn.execute(
                """
                INSERT INTO citizen_vehicles (
                    id, user_id, category, manufacturer, model, color,
                    registration_number, fuel_type, photo_data_url, is_primary, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    data["id"],
                    data["user_id"],
                    data["category"],
                    data["manufacturer"],
                    data["model"],
                    data["color"],
                    data["registration_number"],
                    data["fuel_type"],
                    data.get("photo_data_url", ""),
                    is_prim,
                    data["created_at"],
                ),
            )
            conn.execute("COMMIT;")
        return self.get_vehicle_for_user(data["id"], data["user_id"])  # type: ignore[return-value]

    def update_vehicle(self, vehicle_id: str, user_id: str, fields: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        allowed = {"category", "manufacturer", "model", "color", "registration_number", "fuel_type", "photo_data_url"}
        updates = {k: v for k, v in fields.items() if k in allowed and v is not None}
        if not updates:
            return self.get_vehicle_for_user(vehicle_id, user_id)
        cols = ", ".join(f"{k} = ?" for k in updates.keys())
        vals = list(updates.values()) + [vehicle_id, user_id]
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(f"UPDATE citizen_vehicles SET {cols} WHERE id = ? AND user_id = ?", vals)
            conn.execute("COMMIT;")
        return self.get_vehicle_for_user(vehicle_id, user_id)

    def set_primary_vehicle(self, vehicle_id: str, user_id: str) -> Optional[Dict[str, Any]]:
        if not self.get_vehicle_for_user(vehicle_id, user_id):
            return None
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute("UPDATE citizen_vehicles SET is_primary = 0 WHERE user_id = ?", (user_id,))
            conn.execute("UPDATE citizen_vehicles SET is_primary = 1 WHERE id = ? AND user_id = ?", (vehicle_id, user_id))
            conn.execute("COMMIT;")
        return self.get_vehicle_for_user(vehicle_id, user_id)

    def delete_vehicle(self, vehicle_id: str, user_id: str) -> bool:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            cur = conn.execute("DELETE FROM citizen_vehicles WHERE id = ? AND user_id = ?", (vehicle_id, user_id))
            conn.execute("COMMIT;")
            return cur.rowcount > 0

    # -------- Cameras & Detections --------
    def list_cameras(self) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute("SELECT * FROM camera_sources ORDER BY id ASC").fetchall()
            return [dict(r) for r in rows]

    def record_detection(self, det: Dict[str, Any]) -> Dict[str, Any]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                """
                INSERT INTO camera_detections (
                    id, camera_id, junction_id, event_category, confidence,
                    vehicle_info, signal_phase, recommended_action, severity,
                    acknowledged, acknowledged_by, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)
                """,
                (
                    det["id"],
                    det["camera_id"],
                    det["junction_id"],
                    det["event_category"],
                    det["confidence"],
                    det.get("vehicle_info", ""),
                    det["signal_phase"],
                    det["recommended_action"],
                    det["severity"],
                    det["created_at"],
                ),
            )
            conn.execute(
                "UPDATE camera_sources SET last_detection_at = ? WHERE id = ?",
                (det["created_at"], det["camera_id"]),
            )
            conn.execute("COMMIT;")
        return {**det, "acknowledged": False, "acknowledged_by": None}

    def list_detections(self, limit: int = 20) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT * FROM camera_detections ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [{**dict(r), "acknowledged": bool(r["acknowledged"])} for r in rows]

    def acknowledge_detection(self, det_id: str, actor_id: str) -> Optional[Dict[str, Any]]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                "UPDATE camera_detections SET acknowledged = 1, acknowledged_by = ? WHERE id = ?",
                (actor_id, det_id),
            )
            conn.execute("COMMIT;")
            row = conn.execute("SELECT * FROM camera_detections WHERE id = ?", (det_id,)).fetchone()
            return {**dict(row), "acknowledged": bool(row["acknowledged"])} if row else None

    # -------- Signal Command Audits --------
    def record_signal_audit(self, audit: Dict[str, Any]) -> Dict[str, Any]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                """
                INSERT INTO signal_command_audits (
                    id, junction_id, operator_id, operator_name,
                    command_type, before_state, after_state, gateway_mode, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    audit["id"],
                    audit["junction_id"],
                    audit["operator_id"],
                    audit["operator_name"],
                    audit["command_type"],
                    audit["before_state"],
                    audit["after_state"],
                    audit.get("gateway_mode", "SANDBOX_SIMULATION_GATEWAY"),
                    audit["created_at"],
                ),
            )
            conn.execute("COMMIT;")
        return audit

    def list_signal_audits(self, limit: int = 20) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT * FROM signal_command_audits ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    # -------- Phase 6.3: Driving Sessions --------
    def create_driving_session(self, session: Dict[str, Any]) -> Dict[str, Any]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                """
                INSERT INTO driving_sessions (
                    id, user_id, vehicle_id, vehicle_plate, vehicle_category,
                    mode, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session["id"],
                    session["user_id"],
                    session.get("vehicle_id"),
                    session["vehicle_plate"],
                    session["vehicle_category"],
                    session["mode"],
                    session["created_at"],
                ),
            )
            conn.execute("COMMIT;")
            row = conn.execute("SELECT * FROM driving_sessions WHERE id = ?", (session["id"],)).fetchone()
            return dict(row)

    def complete_driving_session(self, session_id: str, user_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            row = conn.execute(
                "SELECT * FROM driving_sessions WHERE id = ? AND user_id = ?",
                (session_id, user_id),
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK;")
                return None
            conn.execute(
                """
                UPDATE driving_sessions
                SET distance_m = ?, avg_speed_kmh = ?, signals_followed = ?,
                    violations_count = ?, challans_count = ?, ambulances_yielded = ?,
                    safety_score = ?, xp_earned = ?, duration_sec = ?, completed_at = ?
                WHERE id = ? AND user_id = ?
                """,
                (
                    float(updates.get("distance_m", row["distance_m"])),
                    float(updates.get("avg_speed_kmh", row["avg_speed_kmh"])),
                    int(updates.get("signals_followed", row["signals_followed"])),
                    int(updates.get("violations_count", row["violations_count"])),
                    int(updates.get("challans_count", row["challans_count"])),
                    int(updates.get("ambulances_yielded", row["ambulances_yielded"])),
                    int(updates.get("safety_score", row["safety_score"])),
                    int(updates.get("xp_earned", row["xp_earned"])),
                    int(updates.get("duration_sec", row["duration_sec"])),
                    updates["completed_at"],
                    session_id,
                    user_id,
                ),
            )
            conn.execute("COMMIT;")
            updated = conn.execute("SELECT * FROM driving_sessions WHERE id = ?", (session_id,)).fetchone()
            return dict(updated) if updated else None

    def list_user_driving_sessions(self, user_id: str, limit: int = 30) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT * FROM driving_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
            return [dict(r) for r in rows]

    # -------- Phase 6.3: Simulated e-Challans (Transactional & Deduplicated) --------
    def create_simulated_challan(self, challan: Dict[str, Any]) -> tuple[Dict[str, Any], bool]:
        """Returns (challan_dict, created_bool). Deduplicates via UNIQUE dedup_key."""
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            existing = conn.execute(
                "SELECT * FROM simulated_challans WHERE dedup_key = ?",
                (challan["dedup_key"],),
            ).fetchone()
            if existing:
                conn.execute("COMMIT;")
                return dict(existing), False

            from datetime import timedelta
            deadline = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()
            conn.execute(
                """
                INSERT INTO simulated_challans (
                    id, session_id, user_id, vehicle_id, vehicle_plate, vehicle_category,
                    violation_type, mv_act_section, fine_inr, junction_name,
                    speed_kmh, speed_limit_kmh, signal_state, evidence_note,
                    dedup_key, status, source, created_at, review_status, appeal_deadline_at, email_notice_sent
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SIMULATED_ISSUED', 'DRIVING_GAME_SIMULATION', ?, 'PENDING_CI_REVIEW', ?, 1)
                """,
                (
                    challan["id"],
                    challan["session_id"],
                    challan["user_id"],
                    challan.get("vehicle_id"),
                    challan["vehicle_plate"],
                    challan["vehicle_category"],
                    challan["violation_type"],
                    challan["mv_act_section"],
                    int(challan["fine_inr"]),
                    challan["junction_name"],
                    float(challan.get("speed_kmh", 0)),
                    float(challan.get("speed_limit_kmh", 0)),
                    challan.get("signal_state", "N/A"),
                    challan.get("evidence_note", ""),
                    challan["dedup_key"],
                    challan["created_at"],
                    deadline,
                ),
            )
            conn.execute(
                """
                UPDATE driving_sessions
                SET violations_count = violations_count + 1,
                    challans_count = challans_count + 1
                WHERE id = ? AND user_id = ?
                """,
                (challan["session_id"], challan["user_id"]),
            )
            conn.execute("COMMIT;")
            row = conn.execute("SELECT * FROM simulated_challans WHERE id = ?", (challan["id"],)).fetchone()
            return dict(row), True

    def list_user_simulated_challans(self, user_id: str, limit: int = 50) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT * FROM simulated_challans WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
            return [dict(r) for r in rows]

    def pay_user_simulated_challan(self, challan_id: str, user_id: str) -> Optional[Dict[str, Any]]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            row = conn.execute(
                "SELECT * FROM simulated_challans WHERE id = ? AND user_id = ?",
                (challan_id, user_id),
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK;")
                return None
            conn.execute(
                "UPDATE simulated_challans SET status = 'SIMULATED_PAID' WHERE id = ? AND user_id = ?",
                (challan_id, user_id),
            )
            conn.execute("COMMIT;")
            updated = conn.execute("SELECT * FROM simulated_challans WHERE id = ?", (challan_id,)).fetchone()
            return dict(updated) if updated else None

    def list_all_simulated_challans(self, limit: int = 100) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT * FROM simulated_challans ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def submit_challan_appeal(
        self, challan_id: str, user_id: str, reason: str, proof: str = ""
    ) -> Optional[Dict[str, Any]]:
        now = datetime.now(timezone.utc).isoformat()
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            row = conn.execute(
                "SELECT * FROM simulated_challans WHERE id = ? AND user_id = ?",
                (challan_id, user_id),
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK;")
                return None
            conn.execute(
                """
                UPDATE simulated_challans
                SET review_status = 'APPEAL_ON_HOLD',
                    appeal_reason = ?,
                    appeal_proof = ?,
                    appeal_submitted_at = ?
                WHERE id = ? AND user_id = ?
                """,
                (reason.strip(), proof.strip(), now, challan_id, user_id),
            )
            conn.execute("COMMIT;")
            updated = conn.execute("SELECT * FROM simulated_challans WHERE id = ?", (challan_id,)).fetchone()
            return dict(updated) if updated else None

    def ci_review_challan(
        self, challan_id: str, reviewer_name: str, decision: str, remarks: str = ""
    ) -> Optional[Dict[str, Any]]:
        status_map = {
            "APPROVE": "APPROVED_ISSUED",
            "HOLD": "APPEAL_ON_HOLD",
            "WAIVE": "WAIVED_BY_CI",
        }
        new_review_status = status_map.get(decision.upper(), "APPROVED_ISSUED")
        now = datetime.now(timezone.utc).isoformat()
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            row = conn.execute(
                "SELECT * FROM simulated_challans WHERE id = ?",
                (challan_id,),
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK;")
                return None
            conn.execute(
                """
                UPDATE simulated_challans
                SET review_status = ?,
                    ci_reviewer_name = ?,
                    ci_remarks = ?,
                    ci_reviewed_at = ?
                WHERE id = ?
                """,
                (new_review_status, reviewer_name, remarks.strip(), now, challan_id),
            )
            conn.execute("COMMIT;")
            updated = conn.execute("SELECT * FROM simulated_challans WHERE id = ?", (challan_id,)).fetchone()
            return dict(updated) if updated else None

    def get_ci_challan_stats(self) -> Dict[str, Any]:
        with self.connection() as conn:
            rows = [dict(r) for r in conn.execute("SELECT vehicle_plate, review_status FROM simulated_challans").fetchall()]
            plate_counts: Dict[str, int] = {}
            pending = on_hold = approved = waived = 0
            for r in rows:
                plate = r["vehicle_plate"]
                plate_counts[plate] = plate_counts.get(plate, 0) + 1
                st = r.get("review_status") or "PENDING_CI_REVIEW"
                if st == "PENDING_CI_REVIEW":
                    pending += 1
                elif st == "APPEAL_ON_HOLD":
                    on_hold += 1
                elif st == "APPROVED_ISSUED":
                    approved += 1
                elif st == "WAIVED_BY_CI":
                    waived += 1
            multiple_vehicles = sum(1 for cnt in plate_counts.values() if cnt >= 2)
            return {
                "total_challans": len(rows),
                "pending_ci_review": pending,
                "appeals_on_hold": on_hold,
                "approved_issued": approved,
                "waived_by_ci": waived,
                "multiple_challan_vehicles": multiple_vehicles,
                "unique_vehicles": len(plate_counts),
            }

    # -------- Phase 6.3: Emergency Ambulance Corridor Events --------
    def record_emergency_event(self, event: Dict[str, Any]) -> Dict[str, Any]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                """
                INSERT INTO emergency_corridor_events (
                    id, session_id, user_id, ambulance_plate, approach_arm,
                    destination, preemption_status, created_at, cleared_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    event["id"],
                    event.get("session_id"),
                    event.get("user_id"),
                    event["ambulance_plate"],
                    event["approach_arm"],
                    event["destination"],
                    event["preemption_status"],
                    event["created_at"],
                    event.get("cleared_at"),
                ),
            )
            conn.execute("COMMIT;")
            row = conn.execute("SELECT * FROM emergency_corridor_events WHERE id = ?", (event["id"],)).fetchone()
            return dict(row)

    def list_emergency_events(self, limit: int = 30) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                "SELECT * FROM emergency_corridor_events ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]


ecosystem_db = EcosystemDatabase()
