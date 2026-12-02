"""Voice analysis: score recordings, save the result (and the audio), list/delete past analyses."""
import mimetypes
import tempfile
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse

import appsettings
import db
import ml
import security
from auth import client_ip, current_user
from scoring import DISCLAIMER, decide

router = APIRouter(tags=["analysis"])


def thresholds():
    b = ml.state.get("bundle")
    if not b:
        return None
    return {"likely_healthy_below": round(b["t_op"] - b["band"], 4), "likely_pd_above": round(b["t_op"] + b["band"], 4)}


def public_analysis(a):
    return {
        "id": a["id"],
        "created_at": a["created_at"],
        "status": a["status"],
        "score": a["score"],
        "score_percent": round(a["score"] * 100),
        "n_recordings": a["n_recordings"],
        "recordings": [{"name": r["name"], "score": r["score"], "has_audio": bool(r.get("file"))}
                       for r in a["recordings"]],
        "errors": a["errors"],
        "threshold": thresholds(),
        "disclaimer": DISCLAIMER,
        "user_id": a["user_id"],
        "user_name": a.get("user_name"),
        "user_email": a.get("user_email"),
    }


def _visible_analysis(analysis_id, user):
    a = db.get_analysis(analysis_id)
    if a is None or (a["user_id"] != user["id"] and user["role"] != "admin"):
        raise HTTPException(404, "Analysis not found")
    return a


@router.post("/predict")
def predict(request: Request, files: List[UploadFile] = File(...), user: dict = Depends(current_user)):
    bundle = ml.state["bundle"]
    if not 1 <= len(files) <= bundle["k_app"]:
        raise HTTPException(400, f"Send between 1 and {bundle['k_app']} recordings.")
    limit_mb = appsettings.max_upload_mb()
    limit = limit_mb * 1024 * 1024
    items = [(f.filename or f"recording_{i + 1}", f.file.read(limit + 1)) for i, f in enumerate(files)]

    results, errors, kept = [], [], []
    with tempfile.TemporaryDirectory() as tmp:
        for i, (name, data) in enumerate(items):
            try:
                if len(data) > limit:
                    raise ValueError(f"File larger than {limit_mb} MB")
                score = ml.score_bytes(data, tmp, i)
                results.append({"name": name, "score": round(score, 4)})
                kept.append(data)
            except Exception as e:  # one bad file should not stop the others
                errors.append({"name": name, "error": str(e)})
    if not results:
        raise HTTPException(422, {"message": "No recording could be analysed.", "errors": errors})

    d = decide([r["score"] for r in results], bundle["t_op"], bundle["band"])
    score = round(d["score"], 4)
    analysis_id = db.create_analysis(user["id"], d["status"], score, results, errors)

    try:  # keep the audio; failing to save it must not lose the result
        folder = db.audio_dir(analysis_id)
        folder.mkdir(parents=True, exist_ok=True)
        for n, (rec, data) in enumerate(zip(results, kept)):
            stored = f"{n + 1}_{security.clean_filename(rec['name'])}"
            (folder / stored).write_bytes(data)
            rec["file"] = stored
        db.set_analysis_recordings(analysis_id, results)
    except OSError:
        pass

    db.log_activity("analysis", user["id"], user["email"], f"#{analysis_id} {d['status']} {score}", client_ip(request))
    return {
        "id": analysis_id,
        "status": d["status"],
        "score": score,
        "threshold": {"likely_healthy_below": round(d["low"], 4), "likely_pd_above": round(d["high"], 4)},
        "recordings": [{"name": r["name"], "score": r["score"]} for r in results],
        "errors": errors,
        "disclaimer": DISCLAIMER,
    }


@router.get("/analyses")
def my_analyses(user: dict = Depends(current_user)):
    return {"analyses": [public_analysis(a) for a in db.list_analyses(user_id=user["id"])]}


@router.get("/analyses/{analysis_id}")
def get_analysis(analysis_id: int, user: dict = Depends(current_user)):
    return public_analysis(_visible_analysis(analysis_id, user))


@router.delete("/analyses/{analysis_id}")
def delete_analysis(analysis_id: int, request: Request, user: dict = Depends(current_user)):
    a = _visible_analysis(analysis_id, user)
    db.delete_analysis(a["id"])
    db.log_activity("analysis_deleted", user["id"], user["email"], f"#{a['id']}", client_ip(request))
    return {"ok": True}


@router.get("/analyses/{analysis_id}/audio/{index}")
def get_audio(analysis_id: int, index: int, user: dict = Depends(current_user)):
    a = _visible_analysis(analysis_id, user)
    if not 0 <= index < len(a["recordings"]) or not a["recordings"][index].get("file"):
        raise HTTPException(404, "Audio not found")
    folder = db.audio_dir(a["id"]).resolve()
    path = (folder / a["recordings"][index]["file"]).resolve()
    if folder not in path.parents or not path.is_file():
        raise HTTPException(404, "Audio not found")
    media = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    return FileResponse(str(path), media_type=media, filename=path.name)
