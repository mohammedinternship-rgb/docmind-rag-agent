import hashlib
import hmac
import os
import secrets
import sqlite3
from typing import Any

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
AUTH_DB_PATH = os.path.join(BASE_DIR, "users.db")
TOKEN_SECRET = os.getenv("AUTH_SECRET", "docmind-local-rag-secret-key-change-me")


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(AUTH_DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_auth_db() -> None:
    with _get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )
        # Seed default demo account if it doesn't exist
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?", ("demo@docmind.ai",)
        ).fetchone()
        if not existing:
            pw_hash = hash_password("demo1234")
            conn.execute(
                "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                ("Demo Student", "demo@docmind.ai", pw_hash),
            )
        conn.commit()


def hash_password(password: str, salt: str | None = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, expected_hex = stored_hash.split("$", 1)
    except ValueError:
        return False
    candidate = hash_password(password, salt)
    return hmac.compare_digest(candidate, stored_hash)


def _create_session(conn: sqlite3.Connection, user_id: int) -> str:
    raw = secrets.token_urlsafe(32)
    sig = hmac.new(TOKEN_SECRET.encode("utf-8"), raw.encode("utf-8"), hashlib.sha256).hexdigest()[:16]
    token = f"{raw}.{sig}"
    conn.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, user_id))
    conn.commit()
    return token


def register_user(name: str, email: str, password: str) -> tuple[str, dict[str, Any]]:
    clean_name = name.strip()
    clean_email = email.strip().lower()
    if not clean_name:
        raise ValueError("Name is required.")
    if "@" not in clean_email or "." not in clean_email.split("@")[-1]:
        raise ValueError("Please enter a valid email address.")
    if len(password) < 6:
        raise ValueError("Password must be at least 6 characters.")

    with _get_conn() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
        if existing:
            raise ValueError("An account with this email already exists.")

        pw_hash = hash_password(password)
        cur = conn.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            (clean_name, clean_email, pw_hash),
        )
        user_id = int(cur.lastrowid)
        token = _create_session(conn, user_id)
        return token, {"id": user_id, "name": clean_name, "email": clean_email}


def authenticate_user(email: str, password: str) -> tuple[str, dict[str, Any]]:
    clean_email = email.strip().lower()
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT id, name, email, password_hash FROM users WHERE email = ?",
            (clean_email,),
        ).fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            raise ValueError("Invalid email or password.")

        token = _create_session(conn, int(row["id"]))
        return token, {"id": int(row["id"]), "name": row["name"], "email": row["email"]}


def get_user_by_token(token: str) -> dict[str, Any] | None:
    if not token:
        return None
    with _get_conn() as conn:
        row = conn.execute(
            """
            SELECT u.id, u.name, u.email
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        if not row:
            return None
        return {"id": int(row["id"]), "name": row["name"], "email": row["email"]}


def delete_session(token: str) -> None:
    if not token:
        return
    with _get_conn() as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
        conn.commit()
