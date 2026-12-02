"""Model loading + decision logic (no audio libs here, so it is easy to test)."""
import math
import numpy as np
import joblib

DISCLAIMER = ("This is a screening aid, not a medical diagnosis. "
              "Please consult a qualified neurologist for evaluation.")


def load_bundle(path):
    b = joblib.load(path)
    need = {"model", "features", "t_op", "band", "k_app"}
    missing = need - set(b)
    if missing:
        raise ValueError(f"Model bundle missing keys: {sorted(missing)}")
    b["t_op"] = float(b["t_op"])
    b["band"] = float(b["band"])
    b["k_app"] = int(b["k_app"])
    return b


def vowel_score(bundle, feats):
    """feats: dict from extract_handcrafted_from_wave. Returns PD-likelihood in [0,1]."""
    row = []
    for name in bundle["features"]:
        v = feats.get(name, np.nan)
        try:
            v = float(v)
        except (TypeError, ValueError):
            v = np.nan
        row.append(v if math.isfinite(v) else np.nan)
    X = np.asarray([row], dtype=float)
    return float(bundle["model"].predict_proba(X)[0, 1])


def decide(scores, t_op, band):
    """Average per-recording scores, then apply threshold +/- inconclusive band."""
    if not scores:
        raise ValueError("No scores to combine")
    avg = float(np.mean(scores))
    high, low = t_op + band, t_op - band
    if avg >= high:
        status = "Likely PD"
    elif avg <= low:
        status = "Likely Healthy"
    else:
        status = "Inconclusive"
    return {"status": status, "score": avg, "low": low, "high": high}
