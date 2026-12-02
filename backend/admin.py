"""Administrator API: users, analyses, activity log, statistics."""
import mimetypes
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

import appsettings
import config
import db
import security
from analysis import public_analysis
from auth import admin_user, client_ip

router = APIRouter(prefix="/admin", tags=["admin"])
public_router = APIRouter(tags=["public"])


class AdminCreateUser(BaseModel):
    name: str = Field(max_length=100)
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)
    role: str = "user"


class AdminUpdateUser(BaseModel):
    name: Optional[str] = Field(default=None, max_length=100)
    role: Optional[str] = None
    status: Optional[str] = None
    password: Optional[str] = Field(default=None, max_length=128)


def _target(user_id):
    u = db.get_user(user_id)
    if u is None:
        raise HTTPException(404, "User not found")
    return u


def _would_remove_last_admin(target):
    return target["role"] == "admin" and target["status"] == "active" and db.count_admins(active_only=True) <= 1


@router.get("/stats")
def stats(admin: dict = Depends(admin_user)):
    data = db.stats()
    data["recent_activity"] = db.list_activity(limit=10)
    return data


@router.get("/users")
def users(q: str = "", admin: dict = Depends(admin_user)):
    return {"users": db.list_users(q)}


@router.post("/users")
def create_user(body: AdminCreateUser, request: Request, admin: dict = Depends(admin_user)):
    name = body.name.strip()
    email = security.normalize_email(body.email)
    if len(name) < 2:
        raise HTTPException(400, "Name must be at least 2 characters")
    if not security.valid_email(email):
        raise HTTPException(400, "Please enter a valid email address")
    if body.role not in ("user", "admin"):
        raise HTTPException(400, "Role must be user or admin")
    problem = security.password_problem(body.password)
    if problem:
        raise HTTPException(400, problem)
    if db.get_user_with_secrets(email=email):
        raise HTTPException(409, "An account with this email already exists")
    user_id = db.create_user(name, email, password_hash=security.hash_password(body.password), role=body.role)
    db.log_activity("admin_create_user", admin["id"], admin["email"], f"{email} ({body.role})", client_ip(request))
    return {"user": db.get_user(user_id)}


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: AdminUpdateUser, request: Request, admin: dict = Depends(admin_user)):
    target = _target(user_id)
    changes, fields = [], {}
    if body.name is not None:
        if len(body.name.strip()) < 2:
            raise HTTPException(400, "Name must be at least 2 characters")
        fields["name"] = body.name.strip()
        changes.append("name")
    if body.role is not None:
        if body.role not in ("user", "admin"):
            raise HTTPException(400, "Role must be user or admin")
        if body.role != target["role"]:
            if target["id"] == admin["id"] or _would_remove_last_admin(target):
                raise HTTPException(400, "You cannot remove your own admin role or the last admin")
            fields["role"] = body.role
            changes.append(f"role={body.role}")
    if body.status is not None:
        if body.status not in ("active", "blocked"):
            raise HTTPException(400, "Status must be active or blocked")
        if body.status != target["status"]:
            if body.status == "blocked" and (target["id"] == admin["id"] or _would_remove_last_admin(target)):
                raise HTTPException(400, "You cannot block yourself or the last admin")
            fields["status"] = body.status
            changes.append(f"status={body.status}")
    if body.password:
        problem = security.password_problem(body.password)
        if problem:
            raise HTTPException(400, problem)
        fields["password_hash"] = security.hash_password(body.password)
        changes.append("password reset")
    if fields:
        db.update_user(user_id, **fields)
        if fields.get("status") == "blocked" or "password_hash" in fields:
            db.delete_user_sessions(user_id)
        db.log_activity("admin_update_user", admin["id"], admin["email"],
                        f"{target['email']}: {', '.join(changes)}", client_ip(request))
    return {"user": db.get_user(user_id)}


@router.delete("/users/{user_id}")
def delete_user(user_id: int, request: Request, admin: dict = Depends(admin_user)):
    target = _target(user_id)
    if target["id"] == admin["id"] or _would_remove_last_admin(target):
        raise HTTPException(400, "You cannot delete yourself or the last admin")
    db.delete_user(user_id)
    db.log_activity("admin_delete_user", admin["id"], admin["email"], target["email"], client_ip(request))
    return {"ok": True}


@router.get("/analyses")
def analyses(user_id: Optional[int] = None, status: Optional[str] = None, limit: int = 200,
             admin: dict = Depends(admin_user)):
    return {"analyses": [public_analysis(a) for a in db.list_analyses(user_id=user_id, status=status, limit=limit)]}


@router.get("/activity")
def activity(limit: int = 100, action: Optional[str] = None, admin: dict = Depends(admin_user)):
    return {"activity": db.list_activity(limit=limit, action=action)}


# ---------------------------------------------------------------- settings
class SettingsIn(BaseModel):
    appName: Optional[str] = None
    appVersion: Optional[str] = None
    maxUploadSize: Optional[str] = None
    sessionTimeout: Optional[str] = None
    enableNotifications: Optional[bool] = None
    enableAnalytics: Optional[bool] = None
    maintenanceMode: Optional[bool] = None


@router.get("/settings")
def get_settings(admin: dict = Depends(admin_user)):
    return {"settings": appsettings.get_settings()}


@router.put("/settings")
def put_settings(body: SettingsIn, request: Request, admin: dict = Depends(admin_user)):
    try:
        changes = appsettings.clean(body.model_dump())
    except ValueError as e:
        raise HTTPException(400, str(e))
    db.kv_set("settings", {**appsettings.get_settings(), **changes})
    db.log_activity("admin_settings", admin["id"], admin["email"], ", ".join(sorted(changes)), client_ip(request))
    return {"settings": appsettings.get_settings()}


# ---------------------------------------------------------------- public content (managed by admin)
class ContentItem(BaseModel):
    id: int
    title: str = Field(max_length=120)
    description: str = Field(max_length=500)
    type: str = Field(max_length=20)


class ContentIn(BaseModel):
    items: List[ContentItem] = Field(max_length=200)


DEFAULT_CONTENT = [
    {"id": 1, "title": "Voice Screening", "description": "Public screening page for demo users", "type": "page"},
    {"id": 2, "title": "Technology Overview", "description": "Highlights AI and screening capabilities", "type": "content"},
]


@router.get("/content")
def admin_get_content(admin: dict = Depends(admin_user)):
    return {"items": db.kv_get("content_items", DEFAULT_CONTENT)}


@router.put("/content")
def admin_put_content(body: ContentIn, request: Request, admin: dict = Depends(admin_user)):
    items = [i.model_dump() for i in body.items]
    for i in items:
        i["title"], i["description"] = i["title"].strip(), i["description"].strip()
        if not i["title"] or not i["description"] or i["type"] not in ("page", "content"):
            raise HTTPException(400, "Each item needs a title, a description and type page or content")
    db.kv_set("content_items", items)
    db.log_activity("admin_content", admin["id"], admin["email"], f"{len(items)} items", client_ip(request))
    return {"items": items}


@public_router.get("/content")
def public_content():
    return {"items": db.kv_get("content_items", DEFAULT_CONTENT)}


# ---------------------------------------------------------------- documents
DOC_STATUSES = ("Draft", "In Review", "Approved")


class DocumentUpdate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=150)
    status: Optional[str] = None


def _public_document(d):
    name = d["original_name"]
    return {
        "id": d["id"], "title": d["title"], "type": (name.rsplit(".", 1)[-1].upper() if "." in name else "FILE")[:6],
        "author": d.get("author") or "Unknown", "size": d["size"], "status": d["status"],
        "uploaded": d["uploaded_at"][:10], "filename": name,
    }


@router.get("/documents")
def documents(admin: dict = Depends(admin_user)):
    return {"documents": [_public_document(d) for d in db.list_documents()]}


@router.post("/documents")
def upload_document(request: Request, file: UploadFile = File(...), title: str = Form(""), status: str = Form("Draft"),
                    admin: dict = Depends(admin_user)):
    if status not in DOC_STATUSES:
        raise HTTPException(400, "Status must be Draft, In Review or Approved")
    limit = config.MAX_DOC_MB * 1024 * 1024
    data = file.file.read(limit + 1)
    if not data:
        raise HTTPException(400, "The file is empty")
    if len(data) > limit:
        raise HTTPException(400, f"File is larger than {config.MAX_DOC_MB} MB")
    original = security.clean_filename(file.filename, "document")
    name = (title or "").strip() or original
    doc_id = db.create_document(name[:150], original, len(data), status, admin["id"])
    folder = config.DOCS_DIR / str(doc_id)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / original).write_bytes(data)
    db.set_document_file(doc_id, original)
    db.log_activity("admin_document_upload", admin["id"], admin["email"], f"{name} ({len(data)} bytes)", client_ip(request))
    return {"document": _public_document(db.get_document(doc_id))}


@router.patch("/documents/{doc_id}")
def update_document(doc_id: int, body: DocumentUpdate, request: Request, admin: dict = Depends(admin_user)):
    doc = db.get_document(doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    title = body.title.strip() if body.title is not None else None
    if title is not None and not title:
        raise HTTPException(400, "Title cannot be empty")
    if body.status is not None and body.status not in DOC_STATUSES:
        raise HTTPException(400, "Status must be Draft, In Review or Approved")
    db.update_document(doc_id, title=title, status=body.status)
    db.log_activity("admin_document_update", admin["id"], admin["email"], doc["title"], client_ip(request))
    return {"document": _public_document(db.get_document(doc_id))}


@router.delete("/documents/{doc_id}")
def delete_document(doc_id: int, request: Request, admin: dict = Depends(admin_user)):
    doc = db.get_document(doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    db.delete_document(doc_id)
    db.log_activity("admin_document_delete", admin["id"], admin["email"], doc["title"], client_ip(request))
    return {"ok": True}


@router.get("/documents/{doc_id}/download")
def download_document(doc_id: int, admin: dict = Depends(admin_user)):
    doc = db.get_document(doc_id)
    if doc is None or not doc["stored_name"]:
        raise HTTPException(404, "Document not found")
    folder = (config.DOCS_DIR / str(doc["id"])).resolve()
    path = (folder / doc["stored_name"]).resolve()
    if folder not in path.parents or not path.is_file():
        raise HTTPException(404, "Document not found")
    return FileResponse(str(path), media_type=mimetypes.guess_type(path.name)[0] or "application/octet-stream",
                        filename=doc["original_name"])
