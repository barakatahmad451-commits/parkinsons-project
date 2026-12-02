"""Audio decoding + scoring of one recording."""
import subprocess
from pathlib import Path

import config
from scoring import load_bundle, vowel_score

MIN_SECONDS = 0.5
MAX_SECONDS = 30.0
state = {}


def load():
    state["bundle"] = load_bundle(config.MODEL_PATH)


def to_wav16k(src, dst):
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-ac", "1", "-ar", "16000", "-f", "wav", str(dst)]
    r = subprocess.run(cmd, capture_output=True, timeout=60)
    if r.returncode != 0 or not Path(dst).exists():
        raise ValueError("Could not read this audio file")


def reduce_noise(wav_path):
    """Clean the decoded wav in place. Any failure leaves the original audio untouched."""
    try:
        import soundfile as sf

        from denoise import denoise

        y, sr = sf.read(str(wav_path), dtype="float32")
        cleaned, info = denoise(y, sr)
        if info["applied"] or info["reason"] != "too short":
            sf.write(str(wav_path), cleaned, sr, subtype="PCM_16")
        return info
    except Exception:
        return None


def score_bytes(data, tmp, index):
    """Score one recording given as raw bytes. Returns PD-likelihood in [0, 1]."""
    from voice_features import extract_handcrafted_from_wave, load_wave  # heavy imports, loaded lazily

    if not data:
        raise ValueError("Empty file")
    src = Path(tmp) / f"in_{index}"
    src.write_bytes(data)
    wav = Path(tmp) / f"in_{index}.wav"
    to_wav16k(src, wav)
    if config.DENOISE:
        reduce_noise(wav)
    y = load_wave(wav)
    seconds = len(y) / 16000
    if seconds < MIN_SECONDS:
        raise ValueError("Recording too short or silent")
    if seconds > MAX_SECONDS:
        y = y[: int(MAX_SECONDS * 16000)]
    return vowel_score(state["bundle"], extract_handcrafted_from_wave(y))
