"""Voice feature extraction (NeuroVoz notebook 01 ka wahi code). Notebook 03 aur backend/app yahi use karenge."""
import numpy as np
from pathlib import Path

TARGET_SR = 16000
TRIM_DB = 35
F0_MIN, F0_MAX = 75, 500
N_MFCC = 13


def _safe(fn):
    try:
        v = fn()
        return float(v) if v is not None and np.isfinite(v) else np.nan
    except Exception:
        return np.nan

def load_wave(path, sr=TARGET_SR):
    import soundfile as sf, librosa
    y, orig = sf.read(str(path), dtype="float32", always_2d=True)
    y = y.mean(axis=1)
    if orig != sr:
        y = librosa.resample(y, orig_sr=orig, target_sr=sr)
    y, _ = librosa.effects.trim(y, top_db=TRIM_DB)
    peak = float(np.max(np.abs(y))) if len(y) else 0.0
    if peak > 0: y = y / peak * 0.9
    return y

def extract_handcrafted_from_wave(y, sr=TARGET_SR):
    import librosa, parselmouth
    from parselmouth.praat import call
    f = {"duration_s": len(y) / sr}
    # ---- Librosa: MFCC + spectral
    mf = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=N_MFCC, n_fft=512, hop_length=160)
    dm = librosa.feature.delta(mf)
    for i in range(N_MFCC):
        f[f"mfcc{i+1}_mean"], f[f"mfcc{i+1}_std"] = mf[i].mean(), mf[i].std()
        f[f"dmfcc{i+1}_mean"], f[f"dmfcc{i+1}_std"] = dm[i].mean(), dm[i].std()
    S = np.abs(librosa.stft(y, n_fft=512, hop_length=160))
    rms = librosa.feature.rms(S=S, frame_length=512)[0]
    spec = {"centroid": librosa.feature.spectral_centroid(S=S, sr=sr)[0],
            "bandwidth": librosa.feature.spectral_bandwidth(S=S, sr=sr)[0],
            "rolloff": librosa.feature.spectral_rolloff(S=S, sr=sr)[0],
            "flatness": librosa.feature.spectral_flatness(S=S)[0],
            "zcr": librosa.feature.zero_crossing_rate(y, frame_length=512, hop_length=160)[0],
            "rms": rms}
    for k, v in spec.items():
        f[f"{k}_mean"], f[f"{k}_std"] = v.mean(), v.std()
    con = librosa.feature.spectral_contrast(S=S, sr=sr, n_bands=5, fmin=100)
    for i in range(con.shape[0]): f[f"contrast{i+1}_mean"] = con[i].mean()
    f["low_energy_ratio"] = float(np.mean(rms < 0.1 * rms.max())) if rms.max() > 0 else np.nan
    # ---- Praat: pitch, jitter, shimmer, HNR, formants
    snd = parselmouth.Sound(y.astype(np.float64), sampling_frequency=sr)
    f0 = snd.to_pitch(pitch_floor=F0_MIN, pitch_ceiling=F0_MAX).selected_array["frequency"]
    v = f0[f0 > 0]
    f["voiced_ratio"] = len(v) / max(1, len(f0))
    if len(v) > 5:
        f["f0_mean"], f["f0_std"] = v.mean(), v.std()
        f["f0_p5"], f["f0_p95"] = np.percentile(v, 5), np.percentile(v, 95)
        f["f0_range"] = f["f0_p95"] - f["f0_p5"]
        f["f0_semitone_std"] = np.std(12 * np.log2(v / np.median(v)))
    pp = call(snd, "To PointProcess (periodic, cc)", F0_MIN, F0_MAX)
    a = (0, 0, 0.0001, 0.02, 1.3)
    f["jitter_local"] = _safe(lambda: call(pp, "Get jitter (local)", *a))
    f["jitter_rap"]   = _safe(lambda: call(pp, "Get jitter (rap)", *a))
    f["jitter_ppq5"]  = _safe(lambda: call(pp, "Get jitter (ppq5)", *a))
    f["jitter_ddp"]   = _safe(lambda: call(pp, "Get jitter (ddp)", *a))
    b = (0, 0, 0.0001, 0.02, 1.3, 1.6)
    f["shimmer_local"] = _safe(lambda: call([snd, pp], "Get shimmer (local)", *b))
    f["shimmer_apq3"]  = _safe(lambda: call([snd, pp], "Get shimmer (apq3)", *b))
    f["shimmer_apq5"]  = _safe(lambda: call([snd, pp], "Get shimmer (apq5)", *b))
    f["shimmer_apq11"] = _safe(lambda: call([snd, pp], "Get shimmer (apq11)", *b))
    f["shimmer_dda"]   = _safe(lambda: call([snd, pp], "Get shimmer (dda)", *b))
    try:
        harm = call(snd, "To Harmonicity (cc)", 0.01, F0_MIN, 0.1, 1.0)
        f["hnr_mean"] = _safe(lambda: call(harm, "Get mean", 0, 0))
        f["hnr_std"]  = _safe(lambda: call(harm, "Get standard deviation", 0, 0))
    except Exception:
        f["hnr_mean"] = f["hnr_std"] = np.nan
    try:
        fm = call(snd, "To Formant (burg)", 0.0, 5, 5500, 0.025, 50)
        for i in (1, 2, 3):
            f[f"F{i}_mean"] = _safe(lambda: call(fm, "Get mean", i, 0, 0, "hertz"))
            f[f"F{i}_std"]  = _safe(lambda: call(fm, "Get standard deviation", i, 0, 0, "hertz"))
    except Exception:
        pass
    return f

def extract_handcrafted(path):
    return extract_handcrafted_from_wave(load_wave(path))
