"""Sign up, sign in (password + Google), sessions, profile."""
import sqlite3
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field

import appsettings
import config
import db
import security

router = APIRouter(prefix="/auth", tags=["auth"])


# ---------------------------------------------------------------- helpers / dependencies
def client_ip(request):
    return request.client.host if request.client else None


def bearer_token(authorization: Optional[str] = Header(None)):
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip() or None
    return None


def current_user(token: Optional[str] = Depends(bearer_token)):
    user = db.get_session_user(security.token_hash(token), appsettings.session_minutes()) if token else None
    if not user:
        raise HTTPException(401, "Please sign in to continue")
    if user["status"] != "active":
        raise HTTPException(403, "This account has been blocked. Please contact the administrator.")
    _maintenance_gate(user["role"])
    return user


def _maintenance_gate(role):
    if role != "admin" and appsettings.maintenance_on():
        raise HTTPException(503, "The system is under maintenance. Please try again later.")


def admin_user(user: dict = Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator access required")
    return user


def _start_session(user_id, request):
    token = security.new_token()
    db.create_session(user_id, security.token_hash(token), client_ip(request), request.headers.get("user-agent"),
                      appsettings.session_minutes())
    return token


# ---------------------------------------------------------------- request bodies
class SignupIn(BaseModel):
    name: str = Field(max_length=100)
    email: str = Field(max_length=254)
    username: Optional[str] = Field(default=None, max_length=60)
    password: str = Field(max_length=128)


class LoginIn(BaseModel):
    email: str = Field(max_length=254)  # an email address or a username
    password: str = Field(max_length=128)


class GoogleIn(BaseModel):
    credential: str = Field(max_length=5000)


class ProfileIn(BaseModel):
    name: Optional[str] = Field(default=None, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=30)
    bio: Optional[str] = Field(default=None, max_length=500)


class PasswordIn(BaseModel):
    current_password: Optional[str] = Field(default=None, max_length=128)
    new_password: str = Field(max_length=128)


# ---------------------------------------------------------------- routes
@router.get("/config")
def public_config():
    return {"google_client_id": config.GOOGLE_CLIENT_ID or None}


@router.post("/signup")
def signup(body: SignupIn, request: Request):
    name = body.name.strip()
    email = security.normalize_email(body.email)
    ip = client_ip(request)
    _maintenance_gate("user")
    if len(name) < 2:
        raise HTTPException(400, "Name must be at least 2 characters")
    if not security.valid_email(email):
        raise HTTPException(400, "Please enter a valid email address")
    username = security.normalize_username(body.username) or None
    if username and not security.valid_username(username):
        raise HTTPException(400, "Username must be 3-30 characters: letters, numbers, dot or underscore")
    problem = security.password_problem(body.password)
    if problem:
        raise HTTPException(400, problem)
    if db.get_user_with_secrets(email=email):
        raise HTTPException(409, "An account with this email already exists")
    if username and db.get_user_with_secrets(username=username):
        raise HTTPException(409, "This username is already taken")
    try:
        user_id = db.create_user(name, email, password_hash=security.hash_password(body.password), username=username)
    except sqlite3.IntegrityError:
        raise HTTPException(409, "This email or username is already in use")
    db.log_activity("signup", user_id, email, "email" + (f", username {username}" if username else ""), ip)
    # No session here: the person signs in on the login page next.
    return {"user": db.get_user(user_id)}


@router.post("/login")
def login(body: LoginIn, request: Request):
    email = security.normalize_email(body.email)   # may be a username; it is only the lookup key
    ip = client_ip(request)
    by_email, by_ip = db.recent_login_failures(email, ip)
    if by_email >= config.MAX_LOGIN_FAILS_PER_EMAIL or by_ip >= config.MAX_LOGIN_FAILS_PER_IP:
        raise HTTPException(429, f"Too many failed attempts. Please try again in {config.LOCK_MINUTES} minutes.")
    if "@" in email:
        row = db.get_user_with_secrets(email=email)
    else:
        row = db.get_user_with_secrets(username=security.normalize_username(email))
    if row and row["password_hash"]:
        ok = security.verify_password(body.password, row["password_hash"])
    else:
        security.burn_time()
        ok = False
    if not ok:
        db.log_activity("login_failed", row["id"] if row else None, email, "", ip)
        raise HTTPException(401, "Invalid email/username or password")
    if row["status"] != "active":
        db.log_activity("login_blocked", row["id"], row["email"], "", ip)
        raise HTTPException(403, "This account has been blocked. Please contact the administrator.")
    _maintenance_gate(row["role"])
    db.update_user(row["id"], last_login_at=db.now())
    db.log_activity("login", row["id"], row["email"], "", ip)
    return {"token": _start_session(row["id"], request), "user": db.get_user(row["id"])}


@router.post("/google")
def google_login(body: GoogleIn, request: Request):
    ip = client_ip(request)
    try:
        info = security.verify_google_credential(body.credential, config.GOOGLE_CLIENT_ID)
    except ValueError as e:
        raise HTTPException(400, str(e))
    row = db.get_user_with_secrets(google_sub=info["sub"])
    created = False
    if row is None:
        row = db.get_user_with_secrets(email=info["email"])
        if row is not None:
            db.update_user(row["id"], google_sub=info["sub"])
            db.log_activity("google_linked", row["id"], info["email"], "", ip)
        else:
            _maintenance_gate("user")
            user_id = db.create_user(info["name"], info["email"], google_sub=info["sub"])
            row = db.get_user_with_secrets(email=info["email"])
            created = True
            db.log_activity("signup", user_id, info["email"], "google", ip)
    if row["status"] != "active":
        db.log_activity("login_blocked", row["id"], info["email"], "google", ip)
        raise HTTPException(403, "This account has been blocked. Please contact the administrator.")
    _maintenance_gate(row["role"])
    db.update_user(row["id"], last_login_at=db.now())
    if not created:
        db.log_activity("google_login", row["id"], info["email"], "", ip)
    return {"token": _start_session(row["id"], request), "user": db.get_user(row["id"])}


@router.post("/logout")
def logout(request: Request, token: Optional[str] = Depends(bearer_token)):
    if token:
        user = db.get_session_user(security.token_hash(token))
        db.delete_session(security.token_hash(token))
        if user:
            db.log_activity("logout", user["id"], user["email"], "", client_ip(request))
    return {"ok": True}


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return {"user": user}


@router.patch("/me")
def update_me(body: ProfileIn, request: Request, user: dict = Depends(current_user)):
    fields = {}
    if body.name is not None:
        if len(body.name.strip()) < 2:
            raise HTTPException(400, "Name must be at least 2 characters")
        fields["name"] = body.name.strip()
    if body.phone is not None:
        fields["phone"] = body.phone.strip()
    if body.bio is not None:
        fields["bio"] = body.bio.strip()
    db.update_user(user["id"], **fields)
    db.log_activity("profile_updated", user["id"], user["email"], ",".join(fields), client_ip(request))
    return {"user": db.get_user(user["id"])}


@router.post("/change-password")
def change_password(body: PasswordIn, request: Request, user: dict = Depends(current_user),
                    token: Optional[str] = Depends(bearer_token)):
    row = db.get_user_with_secrets(email=user["email"])
    if row["password_hash"]:
        if not body.current_password or not security.verify_password(body.current_password, row["password_hash"]):
            db.log_activity("password_change_failed", user["id"], user["email"], "", client_ip(request))
            raise HTTPException(400, "Current password is incorrect")
    problem = security.password_problem(body.new_password)
    if problem:
        raise HTTPException(400, problem)
    db.update_user(user["id"], password_hash=security.hash_password(body.new_password))
    db.delete_user_sessions(user["id"], keep_hash=security.token_hash(token) if token else None)
    db.log_activity("password_changed", user["id"], user["email"], "", client_ip(request))
    return {"ok": True}
