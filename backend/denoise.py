"""Gentle background-noise reduction for voice recordings (numpy + scipy only).

Why it is careful: the model was trained on clean studio recordings, and jitter / shimmer / HNR are very
sensitive to processing. So this only acts when it is both needed and safe:
  1. a 60 Hz high-pass removes mic rumble and mains hum (below the lowest voice pitch we analyse, 75 Hz);
  2. stationary spectral subtraction removes steady hiss / fan noise, with the noise profile taken from the
     quiet frames of the recording itself;
  3. it does nothing when the recording is already clean, or when there is no pause to learn the noise from.
"""
import numpy as np
from scipy import signal

SR = 16000
N_FFT = 512
HOP = 128
CLEAN_SNR_DB = 35.0     # at or above this the recording is clean: leave it alone
MIN_PAUSE_DB = 8.0      # quiet frames must be this far below loud frames, or they may be voice, not noise
OVERSUBTRACT = 1.0      # 1.0 = mild
GAIN_FLOOR = 0.15       # never cut a bin by more than ~16 dB (keeps the voice natural)


def _frame_db(y):
    frames = np.lib.stride_tricks.sliding_window_view(y, N_FFT)[::HOP]
    rms = np.sqrt(np.mean(frames ** 2, axis=1)) + 1e-9
    return 20 * np.log10(rms)


def estimate_snr_db(y):
    """Rough SNR from the loudest and quietest frames, or None when there is no clear pause."""
    if len(y) < N_FFT * 4:
        return None
    db = _frame_db(y)
    loud, quiet = np.percentile(db, 90), np.percentile(db, 10)
    gap = float(loud - quiet)
    return gap if gap >= MIN_PAUSE_DB else None


def denoise(y, sr=SR):
    """Return (cleaned_signal, info). The input is never modified in place."""
    y = np.asarray(y, dtype=np.float32)
    info = {"applied": False, "snr_db": None, "reason": ""}
    if sr != SR or len(y) < N_FFT * 4:
        info["reason"] = "too short"
        return y, info

    sos = signal.butter(4, 60, btype="highpass", fs=sr, output="sos")
    y = signal.sosfiltfilt(sos, y).astype(np.float32)

    snr = estimate_snr_db(y)
    info["snr_db"] = None if snr is None else round(snr, 1)
    if snr is None:
        info["reason"] = "no clear pause to learn the noise from"
        return y, info
    if snr >= CLEAN_SNR_DB:
        info["reason"] = "already clean"
        return y, info

    _, _, Z = signal.stft(y, fs=sr, nperseg=N_FFT, noverlap=N_FFT - HOP, boundary="zeros", padded=True)
    mag, phase = np.abs(Z), np.angle(Z)
    energy = np.log(np.mean(mag ** 2, axis=0) + 1e-12)
    n_noise = max(5, int(0.12 * mag.shape[1]))
    quiet = np.argsort(energy)[:n_noise]
    noise = np.mean(mag[:, quiet], axis=1, keepdims=True)

    gain = np.maximum(1.0 - OVERSUBTRACT * noise / (mag + 1e-9), GAIN_FLOOR)
    # smooth over time and frequency so no "musical noise" (random bleeps) is left behind
    gain = signal.convolve2d(gain, np.ones((3, 3)) / 9.0, mode="same", boundary="symm")
    gain = np.clip(gain, GAIN_FLOOR, 1.0)

    _, out = signal.istft(mag * gain * np.exp(1j * phase), fs=sr, nperseg=N_FFT, noverlap=N_FFT - HOP, boundary=True)
    out = out[: len(y)]
    if len(out) < len(y):
        out = np.pad(out, (0, len(y) - len(out)))
    info["applied"] = True
    info["reason"] = "noise reduced"
    return out.astype(np.float32), info
