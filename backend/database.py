"""SQLite persistence layer for MiniGPT."""

from __future__ import annotations

import os
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from .assistants import BUILTIN_ASSISTANTS

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "minigpt.db"

def _default_settings() -> dict[str, str]:
    env_model = (os.getenv("GEMINI_MODEL") or "gemini-3.8-flash").strip() or "gemini-3.8-flash"
    return {
        "default_assistant": "general",
        "default_model": env_model,
        "language": "English",
        "custom_system_prompt": "",
        "response_style": "balanced",
        "temperature": "0.7",
        "user_name": "MiniGPT User",
        "user_email": "Personal Workspace",
    }


DEFAULT_SETTINGS: dict[str, str] = _default_settings()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def make_title(text: str, max_len: int = 48) -> str:
    clean = " ".join((text or "").strip().split())
    if not clean:
        return "New Chat"
    if len(clean) <= max_len:
        return clean
    truncated = clean[:max_len].rsplit(" ", 1)[0].strip()
    return (truncated or clean[:max_len]).rstrip(".,;:") + "..."


class Database:
    """Thread-safe SQLite wrapper with WAL mode and foreign key enforcement."""

    def __init__(self, db_path: str | Path | None = None) -> None:
        raw_path = db_path or os.getenv("DATABASE_PATH")
        if raw_path:
            p = Path(raw_path)
            if not p.is_absolute():
                p = Path(__file__).resolve().parent / p
            self.db_path = p
        else:
            self.db_path = DEFAULT_DB_PATH

        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS assistants (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    system_prompt TEXT NOT NULL,
                    icon TEXT NOT NULL DEFAULT 'Sparkles',
                    is_builtin INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    assistant_id TEXT NOT NULL DEFAULT 'general',
                    custom_system_prompt TEXT NOT NULL DEFAULT '',
                    model TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL CHECK(role IN ('user', 'model')),
                    content TEXT NOT NULL,
                    feedback TEXT CHECK(feedback IN ('like', 'dislike') OR feedback IS NULL),
                    model TEXT,
                    error INTEGER NOT NULL DEFAULT 0,
                    stopped INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
                    ON messages (conversation_id, created_at);

                CREATE INDEX IF NOT EXISTS idx_conversations_updated
                    ON conversations (updated_at DESC);

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                """
            )

            now = utc_now_iso()
            for item in BUILTIN_ASSISTANTS:
                conn.execute(
                    """
                    INSERT INTO assistants (id, name, description, system_prompt, icon, is_builtin, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, 1, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        name = excluded.name,
                        description = excluded.description,
                        system_prompt = excluded.system_prompt,
                        icon = excluded.icon
                    WHERE assistants.is_builtin = 1
                    """,
                    (
                        item["id"],
                        item["name"],
                        item["description"],
                        item["system_prompt"],
                        item["icon"],
                        now,
                        now,
                    ),
                )

            for key, value in _default_settings().items():
                conn.execute(
                    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                    (key, value),
                )
            conn.commit()

    # ------------------------------------------------------------------
    # Assistants
    # ------------------------------------------------------------------
    def _row_to_assistant(self, row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "name": row["name"],
            "description": row["description"],
            "system_prompt": row["system_prompt"],
            "icon": row["icon"],
            "is_builtin": bool(row["is_builtin"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def list_assistants(self) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM assistants ORDER BY is_builtin DESC, created_at ASC"
            ).fetchall()
            return [self._row_to_assistant(r) for r in rows]

    def get_assistant(self, assistant_id: str) -> Optional[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM assistants WHERE id = ?", (assistant_id,)
            ).fetchone()
            return self._row_to_assistant(row) if row else None

    def create_assistant(
        self, name: str, description: str, system_prompt: str, icon: str = "Sparkles"
    ) -> dict[str, Any]:
        assistant_id = f"custom-{uuid.uuid4().hex[:12]}"
        now = utc_now_iso()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO assistants (id, name, description, system_prompt, icon, is_builtin, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 0, ?, ?)
                """,
                (assistant_id, name, description, system_prompt, icon or "Sparkles", now, now),
            )
            conn.commit()
            row = conn.execute(
                "SELECT * FROM assistants WHERE id = ?", (assistant_id,)
            ).fetchone()
            return self._row_to_assistant(row)

    def update_assistant(self, assistant_id: str, **fields: Any) -> Optional[dict[str, Any]]:
        existing = self.get_assistant(assistant_id)
        if not existing or existing["is_builtin"]:
            return None
        allowed = {"name", "description", "system_prompt", "icon"}
        updates = {k: v for k, v in fields.items() if k in allowed and v is not None}
        if not updates:
            return existing
        updates["updated_at"] = utc_now_iso()
        clause = ", ".join(f"{k} = ?" for k in updates)
        params = list(updates.values()) + [assistant_id]
        with self._lock, self._connect() as conn:
            conn.execute(f"UPDATE assistants SET {clause} WHERE id = ?", params)
            conn.commit()
            row = conn.execute(
                "SELECT * FROM assistants WHERE id = ?", (assistant_id,)
            ).fetchone()
            return self._row_to_assistant(row) if row else None

    def delete_assistant(self, assistant_id: str) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM assistants WHERE id = ? AND is_builtin = 0", (assistant_id,)
            )
            if cur.rowcount > 0:
                conn.execute(
                    "UPDATE conversations SET assistant_id = 'general' WHERE assistant_id = ?",
                    (assistant_id,),
                )
            conn.commit()
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # Conversations
    # ------------------------------------------------------------------
    def _row_to_conversation(self, row: sqlite3.Row) -> dict[str, Any]:
        keys = row.keys()
        return {
            "id": row["id"],
            "title": row["title"],
            "assistant_id": row["assistant_id"],
            "custom_system_prompt": row["custom_system_prompt"] or "",
            "model": row["model"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "message_count": int(row["message_count"]) if "message_count" in keys else 0,
            "last_message": row["last_message"] if "last_message" in keys else None,
        }

    def list_conversations(self, query: str = "") -> list[dict[str, Any]]:
        q = (query or "").strip().lower()
        base_sql = """
            SELECT
                c.*,
                COUNT(m.id) AS message_count,
                (
                    SELECT m2.content FROM messages m2
                    WHERE m2.conversation_id = c.id
                    ORDER BY m2.created_at DESC, rowid DESC
                    LIMIT 1
                ) AS last_message
            FROM conversations c
            LEFT JOIN messages m ON m.conversation_id = c.id
        """
        params: list[Any] = []
        if q:
            base_sql += """
                WHERE LOWER(c.title) LIKE ?
                   OR EXISTS (
                        SELECT 1 FROM messages ms
                        WHERE ms.conversation_id = c.id
                          AND LOWER(ms.content) LIKE ?
                   )
            """
            like = f"%{q}%"
            params.extend([like, like])

        base_sql += " GROUP BY c.id ORDER BY c.updated_at DESC, c.rowid DESC"

        with self._lock, self._connect() as conn:
            rows = conn.execute(base_sql, params).fetchall()
            return [self._row_to_conversation(r) for r in rows]

    def create_conversation(
        self,
        title: str | None = None,
        assistant_id: str | None = None,
        custom_system_prompt: str | None = None,
        model: str | None = None,
    ) -> dict[str, Any]:
        conv_id = uuid.uuid4().hex
        now = utc_now_iso()
        chosen_assistant = assistant_id or "general"
        if not self.get_assistant(chosen_assistant):
            chosen_assistant = "general"

        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO conversations (id, title, assistant_id, custom_system_prompt, model, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    conv_id,
                    (title or "New Chat").strip() or "New Chat",
                    chosen_assistant,
                    (custom_system_prompt or "").strip(),
                    model,
                    now,
                    now,
                ),
            )
            conn.commit()
            return {
                "id": conv_id,
                "title": (title or "New Chat").strip() or "New Chat",
                "assistant_id": chosen_assistant,
                "custom_system_prompt": (custom_system_prompt or "").strip(),
                "model": model,
                "created_at": now,
                "updated_at": now,
                "message_count": 0,
                "last_message": None,
            }

    def get_conversation(self, conversation_id: str, include_messages: bool = False) -> Optional[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT
                    c.*,
                    (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
                    (SELECT m2.content FROM messages m2 WHERE m2.conversation_id = c.id
                     ORDER BY m2.created_at DESC, rowid DESC LIMIT 1) AS last_message
                FROM conversations c
                WHERE c.id = ?
                """,
                (conversation_id,),
            ).fetchone()
            if not row:
                return None
            conv = self._row_to_conversation(row)
            if include_messages:
                msg_rows = conn.execute(
                    "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC",
                    (conversation_id,),
                ).fetchall()
                conv["messages"] = [self._row_to_message(m) for m in msg_rows]
            return conv

    def update_conversation(self, conversation_id: str, **fields: Any) -> Optional[dict[str, Any]]:
        allowed = {"title", "assistant_id", "custom_system_prompt", "model"}
        updates = {k: v for k, v in fields.items() if k in allowed and v is not None}
        if not updates:
            return self.get_conversation(conversation_id)
        if "assistant_id" in updates and not self.get_assistant(updates["assistant_id"]):
            updates["assistant_id"] = "general"
        updates["updated_at"] = utc_now_iso()
        clause = ", ".join(f"{k} = ?" for k in updates)
        params = list(updates.values()) + [conversation_id]
        with self._lock, self._connect() as conn:
            cur = conn.execute(f"UPDATE conversations SET {clause} WHERE id = ?", params)
            conn.commit()
            if cur.rowcount == 0:
                return None
        return self.get_conversation(conversation_id)

    def delete_conversation(self, conversation_id: str) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
            conn.commit()
            return cur.rowcount > 0

    def clear_all_conversations(self) -> int:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM conversations")
            conn.commit()
            return cur.rowcount

    # ------------------------------------------------------------------
    # Messages
    # ------------------------------------------------------------------
    def _row_to_message(self, row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "conversation_id": row["conversation_id"],
            "role": row["role"],
            "content": row["content"],
            "feedback": row["feedback"],
            "model": row["model"],
            "error": bool(row["error"]),
            "stopped": bool(row["stopped"]),
            "created_at": row["created_at"],
        }

    def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        model: str | None = None,
        error: bool = False,
        stopped: bool = False,
        message_id: str | None = None,
    ) -> dict[str, Any]:
        mid = message_id or uuid.uuid4().hex
        now = utc_now_iso()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO messages (id, conversation_id, role, content, feedback, model, error, stopped, created_at)
                VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)
                """,
                (mid, conversation_id, role, content, model, int(error), int(stopped), now),
            )
            conn.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?", (now, conversation_id)
            )
            conn.commit()
            row = conn.execute("SELECT * FROM messages WHERE id = ?", (mid,)).fetchone()
            return self._row_to_message(row)

    def get_messages(self, conversation_id: str) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC",
                (conversation_id,),
            ).fetchall()
            return [self._row_to_message(r) for r in rows]

    def update_message_feedback(self, message_id: str, feedback: Optional[str]) -> Optional[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "UPDATE messages SET feedback = ? WHERE id = ?", (feedback, message_id)
            )
            conn.commit()
            if cur.rowcount == 0:
                return None
            row = conn.execute("SELECT * FROM messages WHERE id = ?", (message_id,)).fetchone()
            return self._row_to_message(row) if row else None

    def delete_message(self, message_id: str) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM messages WHERE id = ?", (message_id,))
            conn.commit()
            return cur.rowcount > 0

    def delete_trailing_model_messages(self, conversation_id: str) -> int:
        """Delete the latest assistant response (used cleanly for regenerate)."""
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT id, role FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
                (conversation_id,),
            ).fetchone()
            if row and row["role"] == "model":
                conn.execute("DELETE FROM messages WHERE id = ?", (row["id"],))
                conn.commit()
                return 1
            return 0

    # ------------------------------------------------------------------
    # Settings
    # ------------------------------------------------------------------
    def get_settings(self) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT key, value FROM settings").fetchall()
        data: dict[str, Any] = dict(_default_settings())
        for row in rows:
            data[row["key"]] = row["value"]
        try:
            data["temperature"] = float(data.get("temperature", 0.7))
        except (TypeError, ValueError):
            data["temperature"] = 0.7
        return data

    def update_settings(self, updates: dict[str, Any]) -> dict[str, Any]:
        clean = {k: str(v) for k, v in updates.items() if v is not None and k in DEFAULT_SETTINGS}
        if not clean:
            return self.get_settings()
        with self._lock, self._connect() as conn:
            for key, value in clean.items():
                conn.execute(
                    """
                    INSERT INTO settings (key, value) VALUES (?, ?)
                    ON CONFLICT(key) DO UPDATE SET value = excluded.value
                    """,
                    (key, value),
                )
            conn.commit()
        return self.get_settings()
