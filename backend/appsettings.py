"""Admin-editable settings (stored in the database) and how the server uses them."""
import db

DEFAULTS = {
    "appName": "NeuroVoice",
    "appVersion": "1.0.0",
    "maxUploadSize": "10",       # MB per recording
    "sessionTimeout": "120",     # minutes of inactivity before sign-in expires
    "enableNotifications": True,
    "enableAnalytics": True,
    "maintenanceMode": False,    # when on, only admins can use the system
}


def get_settings():
    saved = db.kv_get("settings", {}) or {}
    return {**DEFAULTS, **{k: v for k, v in saved.items() if k in DEFAULTS}}


def _int(value, default, low, high):
    try:
        n = int(float(str(value).strip()))
    except (TypeError, ValueError):
        return default
    return max(low, min(high, n))


def max_upload_mb():
    return _int(get_settings()["maxUploadSize"], 10, 1, 50)


def session_minutes():
    return _int(get_settings()["sessionTimeout"], 120, 5, 43200)


def maintenance_on():
    return bool(get_settings()["maintenanceMode"])


def clean(incoming):
    """Validate a settings dict from the admin form. Raises ValueError with a friendly message."""
    out = {}
    for key, default in DEFAULTS.items():
        if key not in incoming or incoming[key] is None:
            continue
        value = incoming[key]
        if isinstance(default, bool):
            out[key] = bool(value)
        elif key == "maxUploadSize":
            n = _int(value, None, 1, 50) if str(value).strip().replace(".", "", 1).isdigit() else None
            if n is None or not 1 <= float(value) <= 50:
                raise ValueError("Max upload size must be between 1 and 50 MB")
            out[key] = str(n)
        elif key == "sessionTimeout":
            if not str(value).strip().replace(".", "", 1).isdigit() or not 5 <= float(value) <= 43200:
                raise ValueError("Session timeout must be between 5 and 43200 minutes")
            out[key] = str(_int(value, 120, 5, 43200))
        else:
            text = str(value).strip()
            if not text or len(text) > 60:
                raise ValueError(f"{key} must be 1 to 60 characters")
            out[key] = text
    return out
