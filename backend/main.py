"""FastAPI backend for the Parkinson's voice screening app.

Run:  uvicorn main:app --host 0.0.0.0 --port 8000
Needs: ffmpeg installed (browser recordings are webm/ogg), and backend/.env (see .env.example).
"""
import shutil
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import admin
import analysis
import auth
import config
import db
import ml
import security


def seed_admin():
    if not (config.ADMIN_EMAIL and config.ADMIN_PASSWORD):
        print("WARNING: ADMIN_EMAIL / ADMIN_PASSWORD not set in .env - no admin account was created.")
        return
    email = security.normalize_email(config.ADMIN_EMAIL)
    if not security.valid_email(email):
        raise RuntimeError("ADMIN_EMAIL in .env is not a valid email address")
    problem = security.password_problem(config.ADMIN_PASSWORD)
    if problem:
        raise RuntimeError(f"ADMIN_PASSWORD in .env is too weak: {problem}")
    row = db.get_user_with_secrets(email=email)
    if row is None:
        user_id = db.create_user(config.ADMIN_NAME, email, password_hash=security.hash_password(config.ADMIN_PASSWORD),
                                 role="admin")
        db.log_activity("admin_seeded", user_id, email, "created from .env")
    elif row["role"] != "admin":
        db.update_user(row["id"], role="admin", status="active")
        db.log_activity("admin_seeded", row["id"], email, "promoted from .env")


@asynccontextmanager
async def lifespan(app):
    if shutil.which("ffmpeg") is None:
        raise RuntimeError("ffmpeg not found. Install ffmpeg and restart.")
    db.init_db()
    seed_admin()
    ml.load()
    yield
    ml.state.clear()


app = FastAPI(title="Parkinson Voice Screening API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ORIGINS,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(auth.router)
app.include_router(analysis.router)
app.include_router(admin.router)
app.include_router(admin.public_router)


@app.get("/health")
def health():
    b = ml.state.get("bundle")
    return {"status": "ok", "model_loaded": b is not None,
            "t_op": b["t_op"] if b else None, "band": b["band"] if b else None}
