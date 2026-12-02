"""Settings. Values come from backend/.env (simple KEY=VALUE lines) or real environment variables."""
import os
from pathlib import Path

BASE = Path(__file__).resolve().parent


def _load_env_file(path):
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key.strip(), value)


_load_env_file(BASE / ".env")

MODEL_PATH = Path(os.environ.get("MODEL_PATH", BASE / "final_detection.joblib"))
DATA_DIR = Path(os.environ.get("DATA_DIR", BASE / "data"))
DB_PATH = DATA_DIR / "app.db"
AUDIO_DIR = DATA_DIR / "audio"
DOCS_DIR = DATA_DIR / "documents"

ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "").strip()
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")
ADMIN_NAME = os.environ.get("ADMIN_NAME", "Administrator").strip() or "Administrator"
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()

DEFAULT_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173,https://barakatahmad451-commits.github.io"
ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()]

# Background-noise reduction on recordings before analysis. Set DENOISE=0 in .env to switch it off.
DENOISE = os.environ.get("DENOISE", "1").strip().lower() not in ("0", "false", "no", "off")

MAX_DOC_MB = 25
MAX_LOGIN_FAILS_PER_EMAIL = 5   # within LOCK_MINUTES
MAX_LOGIN_FAILS_PER_IP = 20
LOCK_MINUTES = 10
