"""Passwords, session tokens, input checks and Google token verification (standard library only)."""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.]{3,30}$")
_SCRYPT_N, _SCRYPT_R, _SCRYPT_P = 2 ** 14, 8, 1


def normalize_email(email):
    return (email or "").strip().lower()


def normalize_username(username):
    return (username or "").strip().lower()


def valid_username(username):
    return bool(USERNAME_RE.match(username or ""))


def valid_email(email):
    return bool(email) and len(email) <= 254 and bool(EMAIL_RE.match(email))


def password_problem(password):
    """Return a message if the password is not acceptable, else None."""
    if not isinstance(password, str) or len(password) < 8:
        return "Password must be at least 8 characters"
    if len(password) > 128:
        return "Password must be at most 128 characters"
    if not (re.search(r"[a-z]", password) and re.search(r"[A-Z]", password) and re.search(r"\d", password)):
        return "Password must contain uppercase, lowercase, and numbers"
    return None


def _b64(b):
    return base64.b64encode(b).decode("ascii")


def hash_password(password):
    salt = os.urandom(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=_SCRYPT_N, r=_SCRYPT_R, p=_SCRYPT_P, dklen=32)
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64(salt)}${_b64(dk)}"


def verify_password(password, stored):
    try:
        scheme, n, r, p, salt, dk = stored.split("$")
        if scheme != "scrypt":
            return False
        calc = hashlib.scrypt(password.encode("utf-8"), salt=base64.b64decode(salt),
                              n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(calc, base64.b64decode(dk))
    except Exception:
        return False


# Used so that "unknown email" takes as long as "wrong password".
_DUMMY_HASH = hash_password("dummy-Password-1")


def burn_time():
    verify_password("x", _DUMMY_HASH)


def new_token():
    return secrets.token_urlsafe(32)


def token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def clean_filename(name, fallback="recording"):
    base = os.path.basename(name or "") or fallback
    base = re.sub(r"[^A-Za-z0-9._-]", "_", base)[:80].strip("._") or fallback
    return base


def _default_fetch(url, timeout=10):
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def verify_google_credential(credential, client_id, fetch=_default_fetch, now=None):
    """Check a Google ID token. Returns {sub, email, name} or raises ValueError."""
    if not client_id:
        raise ValueError("Google sign-in is not configured on the server")
    if not credential or len(credential) > 5000:
        raise ValueError("Invalid Google credential")
    url = "https://oauth2.googleapis.com/tokeninfo?" + urllib.parse.urlencode({"id_token": credential})
    try:
        info = fetch(url)
    except urllib.error.HTTPError:
        raise ValueError("Google rejected this sign-in")
    except Exception:
        raise ValueError("Could not reach Google to verify the sign-in")
    now = time.time() if now is None else now
    if info.get("aud") != client_id:
        raise ValueError("Google sign-in was issued for a different app")
    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise ValueError("Invalid Google token issuer")
    if str(info.get("email_verified")).lower() != "true":
        raise ValueError("Your Google email is not verified")
    try:
        if float(info.get("exp", 0)) < now:
            raise ValueError("Google sign-in expired, please try again")
    except (TypeError, ValueError) as e:
        if "expired" in str(e):
            raise
        raise ValueError("Invalid Google token")
    email = normalize_email(info.get("email"))
    sub = info.get("sub")
    if not sub or not valid_email(email):
        raise ValueError("Invalid Google token")
    return {"sub": sub, "email": email, "name": (info.get("name") or email.split("@")[0]).strip()[:100]}
