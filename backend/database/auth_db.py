"""
SQLite Persistence Layer for RoadSense AI Authentication & Profiles.
Manages `users` and `refresh_sessions` with foreign keys, indexes,
and atomic transactional refresh-token rotation + replay detection.
"""

import sqlite3
from contextlib import contextmanager
from typing import Optional, Dict, Any, List


class AuthDatabase:
    def __init__(self, db_path: str):
        self.db_path = db_path
        self._init_schema()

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
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    full_name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL CHECK(role IN ('operator', 'officer', 'citizen', 'admin')),
                    organization TEXT DEFAULT '',
                    badge_or_vehicle TEXT DEFAULT '',
                    phone TEXT DEFAULT '',
                    preferred_junction TEXT DEFAULT 'hyd-cyber-towers',
                    avatar_initials TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    last_login_at TEXT
                );
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS refresh_sessions (
                    jti TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    token_hash TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    revoked INTEGER NOT NULL DEFAULT 0,
                    replaced_by_jti TEXT,
                    user_agent TEXT DEFAULT '',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                """
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_user ON refresh_sessions(user_id);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON refresh_sessions(token_hash);")
            conn.execute("COMMIT;")

    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        norm = email.strip().lower()
        with self.connection() as conn:
            row = conn.execute("SELECT * FROM users WHERE email = ?", (norm,)).fetchone()
            return dict(row) if row else None

    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self.connection() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return dict(row) if row else None

    def create_user(self, user: Dict[str, Any]) -> Dict[str, Any]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            try:
                conn.execute(
                    """
                    INSERT INTO users (
                        id, full_name, email, password_hash, role,
                        organization, badge_or_vehicle, phone, preferred_junction,
                        avatar_initials, created_at, last_login_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        user["id"],
                        user["full_name"],
                        user["email"].strip().lower(),
                        user["password_hash"],
                        user["role"],
                        user.get("organization", ""),
                        user.get("badge_or_vehicle", ""),
                        user.get("phone", ""),
                        user.get("preferred_junction", "hyd-cyber-towers"),
                        user["avatar_initials"],
                        user["created_at"],
                        user.get("last_login_at"),
                    ),
                )
                conn.execute("COMMIT;")
            except Exception:
                conn.execute("ROLLBACK;")
                raise
        return self.get_user_by_id(user["id"])  # type: ignore[return-value]

    def update_last_login(self, user_id: str, timestamp: str):
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (timestamp, user_id))
            conn.execute("COMMIT;")

    def update_profile(self, user_id: str, fields: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        allowed = {"full_name", "organization", "badge_or_vehicle", "phone", "preferred_junction", "avatar_initials"}
        updates = {k: v for k, v in fields.items() if k in allowed and v is not None}
        if not updates:
            return self.get_user_by_id(user_id)
        cols = ", ".join(f"{k} = ?" for k in updates.keys())
        vals = list(updates.values()) + [user_id]
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(f"UPDATE users SET {cols} WHERE id = ?", vals)
            conn.execute("COMMIT;")
        return self.get_user_by_id(user_id)

    def update_password_and_revoke_others(self, user_id: str, new_hash: str, keep_jti: Optional[str] = None):
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            try:
                conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (new_hash, user_id))
                if keep_jti:
                    conn.execute(
                        "UPDATE refresh_sessions SET revoked = 1 WHERE user_id = ? AND jti != ?",
                        (user_id, keep_jti),
                    )
                else:
                    conn.execute("UPDATE refresh_sessions SET revoked = 1 WHERE user_id = ?", (user_id,))
                conn.execute("COMMIT;")
            except Exception:
                conn.execute("ROLLBACK;")
                raise

    def create_refresh_session(self, session: Dict[str, Any]):
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute(
                """
                INSERT INTO refresh_sessions (
                    jti, user_id, token_hash, expires_at, revoked, replaced_by_jti, user_agent, created_at
                ) VALUES (?, ?, ?, ?, 0, NULL, ?, ?)
                """,
                (
                    session["jti"],
                    session["user_id"],
                    session["token_hash"],
                    session["expires_at"],
                    session.get("user_agent", ""),
                    session["created_at"],
                ),
            )
            conn.execute("COMMIT;")

    def get_session_by_token_hash(self, token_hash: str) -> Optional[Dict[str, Any]]:
        with self.connection() as conn:
            row = conn.execute(
                "SELECT * FROM refresh_sessions WHERE token_hash = ?",
                (token_hash,),
            ).fetchone()
            return dict(row) if row else None

    def rotate_session_atomic(
        self,
        old_jti: str,
        user_id: str,
        new_session: Dict[str, Any],
    ) -> str:
        """
        Atomically rotates a refresh session.
        Returns: 'OK' | 'REPLAY' | 'NOT_FOUND'
        """
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            try:
                row = conn.execute(
                    "SELECT jti, user_id, revoked FROM refresh_sessions WHERE jti = ?",
                    (old_jti,),
                ).fetchone()
                if not row:
                    conn.execute("ROLLBACK;")
                    return "NOT_FOUND"
                if row["revoked"] == 1:
                    # Token reuse detected! Revoke ALL active sessions for this user.
                    conn.execute("UPDATE refresh_sessions SET revoked = 1 WHERE user_id = ?", (user_id,))
                    conn.execute("COMMIT;")
                    return "REPLAY"

                conn.execute(
                    "UPDATE refresh_sessions SET revoked = 1, replaced_by_jti = ? WHERE jti = ?",
                    (new_session["jti"], old_jti),
                )
                conn.execute(
                    """
                    INSERT INTO refresh_sessions (
                        jti, user_id, token_hash, expires_at, revoked, replaced_by_jti, user_agent, created_at
                    ) VALUES (?, ?, ?, ?, 0, NULL, ?, ?)
                    """,
                    (
                        new_session["jti"],
                        user_id,
                        new_session["token_hash"],
                        new_session["expires_at"],
                        new_session.get("user_agent", ""),
                        new_session["created_at"],
                    ),
                )
                conn.execute("COMMIT;")
                return "OK"
            except Exception:
                conn.execute("ROLLBACK;")
                raise

    def revoke_session_by_token_hash(self, token_hash: str):
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute("UPDATE refresh_sessions SET revoked = 1 WHERE token_hash = ?", (token_hash,))
            conn.execute("COMMIT;")

    def list_user_sessions(self, user_id: str, limit: int = 10) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                """
                SELECT jti, expires_at, revoked, user_agent, created_at
                FROM refresh_sessions
                WHERE user_id = ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (user_id, limit),
            ).fetchall()
            return [dict(r) for r in rows]

    def list_all_users(self) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(
                """
                SELECT id, full_name, email, role, organization, badge_or_vehicle,
                       phone, preferred_junction, avatar_initials, created_at, last_login_at
                FROM users
                ORDER BY created_at DESC
                """
            ).fetchall()
            return [dict(r) for r in rows]

    def update_user_role(self, user_id: str, new_role: str) -> Optional[Dict[str, Any]]:
        with self.connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            conn.execute("UPDATE users SET role = ? WHERE id = ?", (new_role, user_id))
            conn.execute("COMMIT;")
        return self.get_user_by_id(user_id)

    def count_active_sessions_all(self) -> int:
        with self.connection() as conn:
            row = conn.execute("SELECT COUNT(*) AS cnt FROM refresh_sessions WHERE revoked = 0").fetchone()
            return int(row["cnt"]) if row else 0
