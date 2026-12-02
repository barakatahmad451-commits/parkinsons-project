"""SQLite data layer. Every function opens its own short connection."""
import json
import shutil
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    username TEXT COLLATE NOCASE,
    password_hash TEXT,
    google_sub TEXT UNIQUE,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
    phone TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    ip TEXT,
    user_agent TEXT
);
CREATE TABLE IF NOT EXISTS analyses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    status TEXT NOT NULL,
    score REAL NOT NULL,
    n_recordings INTEGER NOT NULL,
    recordings_json TEXT NOT NULL DEFAULT '[]',
    errors_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    email TEXT,
    action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    ip TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    size INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Draft',
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    uploaded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_analyses_user ON analyses(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activity_time ON activity(created_at);
CREATE INDEX IF NOT EXISTS idx_activity_email ON activity(email, action, created_at);
"""


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def ago(**kw):
    return (datetime.now(timezone.utc) - timedelta(**kw)).strftime("%Y-%m-%dT%H:%M:%SZ")


def later(**kw):
    return (datetime.now(timezone.utc) + timedelta(**kw)).strftime("%Y-%m-%dT%H:%M:%SZ")


@contextmanager
def connect():
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(config.DB_PATH), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    with connect() as c:
        c.execute("PRAGMA journal_mode=WAL")
        c.executescript(SCHEMA)
        # Older databases were created before usernames existed.
        cols = [r[1] for r in c.execute("PRAGMA table_info(users)").fetchall()]
        if "username" not in cols:
            c.execute("ALTER TABLE users ADD COLUMN username TEXT COLLATE NOCASE")
        c.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username)")
    config.AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    config.DOCS_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------- users
def _user(row):
    if row is None:
        return None
    d = dict(row)
    d["has_password"] = bool(d.pop("password_hash", None))
    d["has_google"] = bool(d.pop("google_sub", None))
    return d


def create_user(name, email, password_hash=None, google_sub=None, role="user", username=None):
    with connect() as c:
        cur = c.execute(
            "INSERT INTO users (name, email, username, password_hash, google_sub, role, created_at) VALUES (?,?,?,?,?,?,?)",
            (name, email, username, password_hash, google_sub, role, now()),
        )
        return cur.lastrowid


def get_user(user_id):
    with connect() as c:
        return _user(c.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone())


def get_user_with_secrets(email=None, google_sub=None, username=None):
    """Raw row (includes password_hash and google_sub) for login checks."""
    with connect() as c:
        if email is not None:
            row = c.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        elif username is not None:
            row = c.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
        else:
            row = c.execute("SELECT * FROM users WHERE google_sub=?", (google_sub,)).fetchone()
        return dict(row) if row else None


def update_user(user_id, **fields):
    allowed = {"name", "phone", "bio", "role", "status", "password_hash", "google_sub", "last_login_at"}
    sets = {k: v for k, v in fields.items() if k in allowed}
    if not sets:
        return
    cols = ", ".join(f"{k}=?" for k in sets)
    with connect() as c:
        c.execute(f"UPDATE users SET {cols} WHERE id=?", (*sets.values(), user_id))


def count_admins(active_only=True):
    with connect() as c:
        sql = "SELECT COUNT(*) FROM users WHERE role='admin'" + (" AND status='active'" if active_only else "")
        return c.execute(sql).fetchone()[0]


def list_users(q=""):
    like = f"%{q.strip()}%"
    with connect() as c:
        rows = c.execute(
            """SELECT u.*, (SELECT COUNT(*) FROM analyses a WHERE a.user_id=u.id) AS analysis_count
               FROM users u WHERE u.name LIKE ? OR u.email LIKE ? OR u.username LIKE ? ORDER BY u.id DESC""",
            (like, like, like),
        ).fetchall()
        out = []
        for r in rows:
            d = _user(r)
            d["analysis_count"] = r["analysis_count"]
            out.append(d)
        return out


def delete_user(user_id):
    with connect() as c:
        ids = [r[0] for r in c.execute("SELECT id FROM analyses WHERE user_id=?", (user_id,)).fetchall()]
        c.execute("DELETE FROM users WHERE id=?", (user_id,))
    for aid in ids:
        _remove_audio(aid)


# ---------------------------------------------------------------- sessions
def create_session(user_id, token_hash, ip, user_agent, minutes):
    with connect() as c:
        c.execute("DELETE FROM sessions WHERE expires_at < ?", (now(),))
        c.execute(
            "INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip, user_agent) VALUES (?,?,?,?,?,?)",
            (token_hash, user_id, now(), later(minutes=minutes), ip, (user_agent or "")[:200]),
        )


def get_session_user(token_hash, extend_minutes=None):
    """Return the user for a valid session. If extend_minutes is given the session slides forward (inactivity timeout)."""
    with connect() as c:
        row = c.execute(
            """SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
               WHERE s.token_hash=? AND s.expires_at > ?""",
            (token_hash, now()),
        ).fetchone()
        if row is not None and extend_minutes:
            c.execute("UPDATE sessions SET expires_at=? WHERE token_hash=?", (later(minutes=extend_minutes), token_hash))
        return _user(row)


def delete_session(token_hash):
    with connect() as c:
        c.execute("DELETE FROM sessions WHERE token_hash=?", (token_hash,))


def delete_user_sessions(user_id, keep_hash=None):
    with connect() as c:
        if keep_hash:
            c.execute("DELETE FROM sessions WHERE user_id=? AND token_hash<>?", (user_id, keep_hash))
        else:
            c.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))


# ---------------------------------------------------------------- activity
def log_activity(action, user_id=None, email=None, detail="", ip=None):
    with connect() as c:
        c.execute(
            "INSERT INTO activity (user_id, email, action, detail, ip, created_at) VALUES (?,?,?,?,?,?)",
            (user_id, email, action, (detail or "")[:500], ip, now()),
        )


def recent_login_failures(email, ip):
    since = ago(minutes=config.LOCK_MINUTES)
    with connect() as c:
        by_email = c.execute(
            "SELECT COUNT(*) FROM activity WHERE action='login_failed' AND email=? AND created_at>=?",
            (email, since)).fetchone()[0]
        by_ip = c.execute(
            "SELECT COUNT(*) FROM activity WHERE action='login_failed' AND ip=? AND created_at>=?",
            (ip, since)).fetchone()[0] if ip else 0
        return by_email, by_ip


def list_activity(limit=100, action=None):
    limit = max(1, min(int(limit), 500))
    with connect() as c:
        if action:
            rows = c.execute(
                """SELECT a.*, u.name AS user_name FROM activity a LEFT JOIN users u ON u.id=a.user_id
                   WHERE a.action=? ORDER BY a.id DESC LIMIT ?""", (action, limit)).fetchall()
        else:
            rows = c.execute(
                """SELECT a.*, u.name AS user_name FROM activity a LEFT JOIN users u ON u.id=a.user_id
                   ORDER BY a.id DESC LIMIT ?""", (limit,)).fetchall()
        return [dict(r) for r in rows]


# ---------------------------------------------------------------- analyses
def _analysis(row):
    d = dict(row)
    d["recordings"] = json.loads(d.pop("recordings_json") or "[]")
    d["errors"] = json.loads(d.pop("errors_json") or "[]")
    return d


def create_analysis(user_id, status, score, recordings, errors):
    with connect() as c:
        cur = c.execute(
            """INSERT INTO analyses (user_id, created_at, status, score, n_recordings, recordings_json, errors_json)
               VALUES (?,?,?,?,?,?,?)""",
            (user_id, now(), status, score, len(recordings), json.dumps(recordings), json.dumps(errors)),
        )
        return cur.lastrowid


def set_analysis_recordings(analysis_id, recordings):
    with connect() as c:
        c.execute("UPDATE analyses SET recordings_json=? WHERE id=?", (json.dumps(recordings), analysis_id))


def get_analysis(analysis_id):
    with connect() as c:
        row = c.execute(
            """SELECT a.*, u.name AS user_name, u.email AS user_email
               FROM analyses a JOIN users u ON u.id=a.user_id WHERE a.id=?""", (analysis_id,)).fetchone()
        return _analysis(row) if row else None


def list_analyses(user_id=None, status=None, limit=200):
    limit = max(1, min(int(limit), 1000))
    where, args = [], []
    if user_id is not None:
        where.append("a.user_id=?")
        args.append(user_id)
    if status:
        where.append("a.status=?")
        args.append(status)
    sql = """SELECT a.*, u.name AS user_name, u.email AS user_email
             FROM analyses a JOIN users u ON u.id=a.user_id"""
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY a.id DESC LIMIT ?"
    with connect() as c:
        return [_analysis(r) for r in c.execute(sql, (*args, limit)).fetchall()]


def delete_analysis(analysis_id):
    with connect() as c:
        c.execute("DELETE FROM analyses WHERE id=?", (analysis_id,))
    _remove_audio(analysis_id)


# ---------------------------------------------------------------- settings / content (key-value)
def kv_get(key, default=None):
    with connect() as c:
        row = c.execute("SELECT value_json FROM kv WHERE key=?", (key,)).fetchone()
    return json.loads(row[0]) if row else default


def kv_set(key, value):
    with connect() as c:
        c.execute(
            "INSERT INTO kv (key, value_json, updated_at) VALUES (?,?,?) "
            "ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at",
            (key, json.dumps(value), now()),
        )


# ---------------------------------------------------------------- documents
def create_document(title, original_name, size, status, uploaded_by):
    with connect() as c:
        cur = c.execute(
            "INSERT INTO documents (title, original_name, stored_name, size, status, uploaded_by, uploaded_at) "
            "VALUES (?,?,?,?,?,?,?)", (title, original_name, "", size, status, uploaded_by, now()))
        return cur.lastrowid


def set_document_file(doc_id, stored_name):
    with connect() as c:
        c.execute("UPDATE documents SET stored_name=? WHERE id=?", (stored_name, doc_id))


def get_document(doc_id):
    with connect() as c:
        row = c.execute(
            """SELECT d.*, u.name AS author FROM documents d LEFT JOIN users u ON u.id=d.uploaded_by
               WHERE d.id=?""", (doc_id,)).fetchone()
        return dict(row) if row else None


def list_documents():
    with connect() as c:
        rows = c.execute(
            """SELECT d.*, u.name AS author FROM documents d LEFT JOIN users u ON u.id=d.uploaded_by
               ORDER BY d.id DESC""").fetchall()
        return [dict(r) for r in rows]


def update_document(doc_id, title=None, status=None):
    with connect() as c:
        if title is not None:
            c.execute("UPDATE documents SET title=? WHERE id=?", (title, doc_id))
        if status is not None:
            c.execute("UPDATE documents SET status=? WHERE id=?", (status, doc_id))


def delete_document(doc_id):
    with connect() as c:
        c.execute("DELETE FROM documents WHERE id=?", (doc_id,))
    shutil.rmtree(config.DOCS_DIR / str(int(doc_id)), ignore_errors=True)


def audio_dir(analysis_id):
    return config.AUDIO_DIR / str(int(analysis_id))


def _remove_audio(analysis_id):
    shutil.rmtree(audio_dir(analysis_id), ignore_errors=True)


# ---------------------------------------------------------------- stats
def stats():
    with connect() as c:
        one = lambda sql, a=(): c.execute(sql, a).fetchone()[0]
        by_status = {r["status"]: r["n"] for r in c.execute("SELECT status, COUNT(*) AS n FROM analyses GROUP BY status")}
        avg = c.execute("SELECT AVG(score) FROM analyses").fetchone()[0]
        per_day = {r["d"]: r["n"] for r in c.execute(
            "SELECT substr(created_at,1,10) AS d, COUNT(*) AS n FROM analyses WHERE created_at>=? GROUP BY d",
            (ago(days=14),))}
        signups = {r["d"]: r["n"] for r in c.execute(
            "SELECT substr(created_at,1,10) AS d, COUNT(*) AS n FROM users WHERE created_at>=? GROUP BY d",
            (ago(days=14),))}
        days = []
        for i in range(13, -1, -1):
            d = (datetime.now(timezone.utc) - timedelta(days=i)).strftime("%Y-%m-%d")
            days.append({"date": d, "analyses": per_day.get(d, 0), "signups": signups.get(d, 0)})
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        return {
            "users_total": one("SELECT COUNT(*) FROM users"),
            "users_active": one("SELECT COUNT(*) FROM users WHERE status='active'"),
            "users_blocked": one("SELECT COUNT(*) FROM users WHERE status='blocked'"),
            "admins": one("SELECT COUNT(*) FROM users WHERE role='admin'"),
            "analyses_total": one("SELECT COUNT(*) FROM analyses"),
            "analyses_by_status": {
                "Likely PD": by_status.get("Likely PD", 0),
                "Inconclusive": by_status.get("Inconclusive", 0),
                "Likely Healthy": by_status.get("Likely Healthy", 0),
            },
            "average_score": round(avg * 100, 1) if avg is not None else 0,
            "active_sessions": one("SELECT COUNT(*) FROM sessions WHERE expires_at>?", (now(),)),
            "logins_today": one("SELECT COUNT(*) FROM activity WHERE action IN ('login','google_login') AND created_at>=?",
                                (today,)),
            "daily": days,
        }
