#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Reconstruct WAV SFX from the fire_tier3 combat-sheet STFT spectrogram strip.

Reads the bottom 25% of cultivator_sprite_sheet.webp (3 side-by-side STFT
panels), maps brightness → magnitude, and synthesizes audio via Griffin-Lim
ISTFT. Writes short phase clips + a full-action concat into
assets/fire_tier3/audio/, then updates manifest.audio.fileSlots.
"""

from __future__ import annotations

import argparse
import json
import wave
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "assets" / "fire_tier3" / "raw"
AUDIO = ROOT / "assets" / "fire_tier3" / "audio"
MANIFEST = ROOT / "assets" / "fire_tier3" / "manifest.json"
SHEET = RAW / "cultivator_sprite_sheet.webp"
SPEC_REF = RAW / "spectrogram_region_ref.webp"

SAMPLE_RATE = 22050
N_FFT = 512
HOP = 128
GL_ITERS = 48
FMIN = 80.0
FMAX = 6000.0

# Phase → panel order (left / mid / right)
PHASE_NAMES = ("swing", "impact", "burst")
# Legacy slot ids (single-sheet era)
SLOT_MAP = {
    "swing": ["fire_swing_3", "fire_swing_6"],
    "impact": ["fire_swing_4", "fire_swing_7"],
    "burst": ["fire_swing_8", "burst_on"],
}


def load_spectrogram_region(sheet_path: Path = SHEET) -> tuple[np.ndarray, Image.Image]:
    img = Image.open(sheet_path).convert("RGBA")
    w, h = img.size
    y0 = int(round(h * 0.75))
    crop = img.crop((0, y0, w, h))
    RAW.mkdir(parents=True, exist_ok=True)
    crop.save(SPEC_REF, "WEBP", quality=90)
    return np.asarray(crop.convert("RGB"), dtype=np.float32), crop


def detect_panels(rgb: np.ndarray, min_width: int = 80) -> list[tuple[int, int]]:
    """Find contiguous bright spectrogram panels along X."""
    lum = rgb.mean(axis=2)
    col = lum.mean(axis=0)
    k = 15
    smooth = np.convolve(col, np.ones(k) / k, mode="same")
    thr = max(6.0, float(np.percentile(smooth, 20)))
    active = smooth > thr
    regions: list[tuple[int, int]] = []
    in_r = False
    start = 0
    for i, on in enumerate(active):
        if on and not in_r:
            start = i
            in_r = True
        elif not on and in_r:
            if i - start >= min_width:
                regions.append((start, i))
            in_r = False
    if in_r and len(active) - start >= min_width:
        regions.append((start, len(active)))

    if len(regions) >= 3:
        # Keep the three widest panels (ignore watermark crumbs)
        regions = sorted(regions, key=lambda r: r[1] - r[0], reverse=True)[:3]
        regions = sorted(regions, key=lambda r: r[0])
        return regions

    # Fallback: equal thirds of content bbox
    xs = np.where(col > thr)[0]
    if len(xs) == 0:
        w = rgb.shape[1]
        return [(0, w // 3), (w // 3, 2 * w // 3), (2 * w // 3, w)]
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    span = x1 - x0
    third = span // 3
    return [
        (x0, x0 + third),
        (x0 + third, x0 + 2 * third),
        (x0 + 2 * third, x1),
    ]


def rgb_to_magnitude(panel_rgb: np.ndarray) -> np.ndarray:
    """Map magma-like STFT image → linear magnitude (rows=freq, cols=time).

    Image Y: top = high freq, bottom = low freq (verified on sheet).
    Flip so row 0 = lowest frequency for ISTFT.
    """
    # Magma: dark = quiet, yellow/white = loud. Luminance works well.
    lum = panel_rgb.mean(axis=2)
    # Soft floor from darkest 10%
    floor = float(np.percentile(lum, 8))
    peak = float(np.percentile(lum, 99.5))
    mag = np.clip((lum - floor) / max(1e-6, peak - floor), 0.0, 1.0)
    # Mild gamma so mid tones aren't crushed
    mag = mag ** 0.85
    # Flip vertical: image bottom (high row index) → low freq → row 0
    mag = np.flipud(mag)
    return mag.astype(np.float64)


def resample_freq_axis(mag: np.ndarray, n_fft: int, sr: int, fmin: float, fmax: float) -> np.ndarray:
    """Interpolate image freq rows onto STFT bin centers within [fmin, fmax]."""
    n_bins = n_fft // 2 + 1
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    out = np.zeros((n_bins, mag.shape[1]), dtype=np.float64)
    # Map image rows linearly across fmin..fmax
    n_rows = mag.shape[0]
    img_freqs = np.linspace(fmin, fmax, n_rows)
    for bi, f in enumerate(freqs):
        if f < fmin or f > fmax:
            continue
        # linear interp from image
        pos = (f - fmin) / max(1e-9, fmax - fmin) * (n_rows - 1)
        i0 = int(np.floor(pos))
        i1 = min(n_rows - 1, i0 + 1)
        t = pos - i0
        out[bi] = (1 - t) * mag[i0] + t * mag[i1]
    return out


def time_stretch_columns(mag: np.ndarray, n_frames: int) -> np.ndarray:
    if mag.shape[1] == n_frames:
        return mag
    x_old = np.linspace(0.0, 1.0, mag.shape[1])
    x_new = np.linspace(0.0, 1.0, n_frames)
    out = np.zeros((mag.shape[0], n_frames), dtype=np.float64)
    for bi in range(mag.shape[0]):
        out[bi] = np.interp(x_new, x_old, mag[bi])
    return out


def griffin_lim(mag: np.ndarray, n_fft: int, hop: int, n_iter: int, sr: int) -> np.ndarray:
    """Magnitude-only Griffin-Lim reconstruction."""
    # Seed with random phase
    rng = np.random.default_rng(42)
    angles = np.exp(1j * rng.uniform(0, 2 * np.pi, size=mag.shape))
    S = mag * angles
    window = "hann"
    for i in range(n_iter):
        _, x = signal.istft(
            S,
            fs=sr,
            window=window,
            nperseg=n_fft,
            noverlap=n_fft - hop,
            input_onesided=True,
        )
        _, _, S_new = signal.stft(
            x,
            fs=sr,
            window=window,
            nperseg=n_fft,
            noverlap=n_fft - hop,
            nfft=n_fft,
        )
        # Keep target magnitude, adopt new phase; match frame count
        n = min(S_new.shape[1], mag.shape[1])
        phase = np.exp(1j * np.angle(S_new[:, :n]))
        S = mag[:, :n] * phase
        if i == n_iter - 1:
            _, x = signal.istft(
                S,
                fs=sr,
                window=window,
                nperseg=n_fft,
                noverlap=n_fft - hop,
                input_onesided=True,
            )
    # Soft fade edges
    n_fade = min(len(x) // 20, int(0.01 * sr))
    if n_fade > 1:
        fade = np.linspace(0, 1, n_fade)
        x[:n_fade] *= fade
        x[-n_fade:] *= fade[::-1]
    peak = np.max(np.abs(x)) + 1e-12
    x = (0.9 * x / peak).astype(np.float64)
    return x


def write_wav(path: Path, samples: np.ndarray, sr: int = SAMPLE_RATE) -> float:
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = np.clip(samples, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm16.tobytes())
    return len(pcm16) / float(sr)


def phase_durations_from_manifest(manifest: dict) -> dict[str, float]:
    anims = (manifest.get("combat") or {}).get("animations") or {}
    light = anims.get("light") or {}
    heavy = anims.get("heavy") or {}
    burst = anims.get("burst") or {}

    def dur(anim: dict, fallback_fps: float, n_fallback: int) -> float:
        frames = anim.get("frames") or list(range(n_fallback))
        fps = float(anim.get("fps") or fallback_fps)
        return max(0.08, len(frames) / max(1.0, fps))

    # Swing ≈ light startup+a bit; impact ≈ active hit; burst ≈ burst anim slice
    light_fps = float(light.get("fps") or 14)
    heavy_fps = float(heavy.get("fps") or 12)
    burst_fps = float(burst.get("fps") or 12)
    swing = max(0.12, 2.0 / light_fps)  # ~startup whoosh
    impact = max(0.14, 2.0 / heavy_fps)
    burst_d = max(0.28, 4.0 / burst_fps)
    return {"swing": swing, "impact": impact, "burst": burst_d}


def synthesize_panel(panel_rgb: np.ndarray, duration: float) -> np.ndarray:
    mag_img = rgb_to_magnitude(panel_rgb)
    n_frames = max(8, int(round(duration * SAMPLE_RATE / HOP)) + 1)
    mag_img = time_stretch_columns(mag_img, n_frames)
    mag = resample_freq_axis(mag_img, N_FFT, SAMPLE_RATE, FMIN, FMAX)
    # Add tiny noise floor so Griffin-Lim doesn't collapse silent bins oddly
    mag = mag + 1e-4
    audio = griffin_lim(mag, N_FFT, HOP, GL_ITERS, SAMPLE_RATE)
    # Trim / pad to exact duration
    target = int(round(duration * SAMPLE_RATE))
    if len(audio) > target:
        audio = audio[:target]
    elif len(audio) < target:
        audio = np.pad(audio, (0, target - len(audio)))
    return audio


def update_manifest_audio(manifest: dict, paths: dict[str, str], mode: str = "wav_files") -> dict:
    audio = manifest.setdefault("audio", {})
    audio["enabledDefault"] = True
    audio["mode"] = mode
    # Keep synth slots as fallback only
    audio.setdefault("slots", {})
    file_slots = audio.setdefault("fileSlots", {})
    file_slots["note"] = "Real WAVs reconstructed from sheet STFT strip (tools/stft_image_to_wav.py)"
    file_slots["paths"] = paths
    # Sync frame onEnter cues for Startup / Active / Burst phases
    frames = (manifest.get("combat") or {}).get("frames") or []
    cue_by_index = {
        3: "slot:fire_swing_3",  # light startup → swing
        4: "slot:fire_swing_4",  # light active → impact
        6: "slot:fire_swing_6",  # heavy startup → swing
        7: "slot:fire_swing_7",  # heavy active → impact
        8: "slot:fire_swing_8",  # heavy finish → burst
    }
    for fr in frames:
        idx = fr.get("index")
        sfx = fr.setdefault("sfx", {"optional": True})
        if idx in cue_by_index:
            sfx["onEnter"] = cue_by_index[idx]
            sfx["optional"] = True
        elif "onEnter" not in sfx:
            sfx["onEnter"] = None
            sfx["optional"] = True

    anims = (manifest.get("combat") or {}).get("animations") or {}
    # Document phase sync without changing frame lists
    if "light" in anims:
        anims["light"]["sfx"] = {
            "startup": "slot:fire_swing_3",
            "active": "slot:fire_swing_4",
        }
    if "heavy" in anims:
        anims["heavy"]["sfx"] = {
            "startup": "slot:fire_swing_6",
            "active": "slot:fire_swing_7",
            "finish": "slot:fire_swing_8",
        }
    if "burst" in anims:
        anims["burst"]["sfx"] = {"onEnter": "slot:burst_on"}
    return manifest


def run_move_set(
    set_name: str,
    sheet: Path,
    write_manifest: bool = False,
    prefix: str | None = None,
) -> dict:
    """Reconstruct swing/impact/burst WAVs for one move-set sheet.

    Writes ``{set}_{phase}.wav`` (e.g. ``skill_1_impact.wav``) and returns
    slot map ``{set}_swing`` / ``{set}_impact`` / ``{set}_burst``.
    """
    if not sheet.exists():
        raise FileNotFoundError(f"Missing sheet: {sheet}")
    prefix = prefix or set_name

    rgb, _crop = load_spectrogram_region(sheet)
    # Keep per-set spectrogram debug crop
    spec_path = RAW / f"spectrogram_{set_name}_ref.webp"
    _crop.save(spec_path, "WEBP", quality=90)

    panels = detect_panels(rgb)
    print(f"[{set_name}] spectrogram {rgb.shape[1]}x{rgb.shape[0]}; panels={panels}")

    if MANIFEST.exists():
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    else:
        manifest = {}
    durs = phase_durations_from_manifest(manifest)
    print(f"[{set_name}] phase durations (s): {durs}")

    AUDIO.mkdir(parents=True, exist_ok=True)
    wav_meta: dict[str, float] = {}
    slot_paths: dict[str, str] = {}
    clips: list[np.ndarray] = []

    for phase, (x0, x1) in zip(PHASE_NAMES, panels):
        pad = 2
        xa = max(0, x0 - pad)
        xb = min(rgb.shape[1], x1 + pad)
        panel = rgb[:, xa:xb, :]
        row_e = panel.mean(axis=(1, 2))
        ys = np.where(row_e > max(4.0, float(np.percentile(row_e, 15))))[0]
        if len(ys):
            panel = panel[max(0, ys[0] - 1) : min(panel.shape[0], ys[-1] + 2)]
        audio = synthesize_panel(panel, durs[phase])
        out_name = f"{prefix}_{phase}.wav"
        out = AUDIO / out_name
        dur = write_wav(out, audio)
        rel = str(out.relative_to(ROOT)).replace("\\", "/")
        wav_meta[rel] = dur
        slot_paths[f"{prefix}_{phase}"] = rel
        clips.append(audio)
        print(f"  wrote {out_name}  {dur:.3f}s  panel=[{xa}:{xb}]")

    gap = np.zeros(int(0.02 * SAMPLE_RATE), dtype=np.float64)
    full = clips[0]
    for c in clips[1:]:
        full = np.concatenate([full, gap, c])
    full_path = AUDIO / f"{prefix}_full_action.wav"
    full_dur = write_wav(full_path, full)
    full_rel = str(full_path.relative_to(ROOT)).replace("\\", "/")
    wav_meta[full_rel] = full_dur
    slot_paths[f"{prefix}_full_action"] = full_rel
    print(f"  wrote {full_path.name}  {full_dur:.3f}s")

    if write_manifest and MANIFEST.exists():
        audio = manifest.setdefault("audio", {})
        paths = audio.setdefault("fileSlots", {}).setdefault("paths", {})
        paths.update(slot_paths)
        MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    return {"wavs": wav_meta, "slots": slot_paths, "panels": panels, "set": set_name}


def run(sheet: Path = SHEET, write_manifest: bool = True) -> dict:
    """Legacy single-sheet entry (writes swing.wav / impact.wav / burst.wav)."""
    if not sheet.exists():
        raise SystemExit(f"Missing sheet: {sheet}")

    rgb, crop = load_spectrogram_region(sheet)
    panels = detect_panels(rgb)
    print(f"sheet spectrogram {rgb.shape[1]}x{rgb.shape[0]}; panels={panels}")

    if MANIFEST.exists():
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    else:
        manifest = {}

    durs = phase_durations_from_manifest(manifest)
    print(f"phase durations (s): {durs}")

    AUDIO.mkdir(parents=True, exist_ok=True)
    wav_meta: dict[str, float] = {}
    slot_paths: dict[str, str] = {}
    clips: list[np.ndarray] = []

    for name, (x0, x1) in zip(PHASE_NAMES, panels):
        # Pad a couple pixels of context, clamp
        pad = 2
        xa = max(0, x0 - pad)
        xb = min(rgb.shape[1], x1 + pad)
        panel = rgb[:, xa:xb, :]
        # Trim empty vertical margins lightly
        row_e = panel.mean(axis=(1, 2))
        ys = np.where(row_e > max(4.0, float(np.percentile(row_e, 15))))[0]
        if len(ys):
            panel = panel[max(0, ys[0] - 1) : min(panel.shape[0], ys[-1] + 2)]
        audio = synthesize_panel(panel, durs[name])
        out = AUDIO / f"{name}.wav"
        dur = write_wav(out, audio)
        wav_meta[str(out.relative_to(ROOT)).replace("\\", "/")] = dur
        print(f"  wrote {out.name}  {dur:.3f}s  panel=[{xa}:{xb}]")
        clips.append(audio)
        for slot in SLOT_MAP[name]:
            slot_paths[slot] = f"assets/fire_tier3/audio/{name}.wav"

    # Full action = concatenated phases (swing → impact → burst)
    gap = np.zeros(int(0.02 * SAMPLE_RATE), dtype=np.float64)
    full = clips[0]
    for c in clips[1:]:
        full = np.concatenate([full, gap, c])
    full_path = AUDIO / "full_action.wav"
    full_dur = write_wav(full_path, full)
    full_rel = str(full_path.relative_to(ROOT)).replace("\\", "/")
    wav_meta[full_rel] = full_dur
    slot_paths["full_action"] = full_rel
    print(f"  wrote full_action.wav  {full_dur:.3f}s")

    if write_manifest and MANIFEST.exists():
        manifest = update_manifest_audio(manifest, slot_paths, mode="wav_files")
        # Ensure fallback synth specs exist for unmapped slots
        slots = manifest["audio"].setdefault("slots", {})
        for sid in ("fire_swing_3", "fire_swing_4", "fire_swing_6", "fire_swing_7", "fire_swing_8", "burst_on", "dash", "block", "hit"):
            slots.setdefault(
                sid,
                {
                    "kind": "whoosh" if "swing" in sid or sid == "dash" else ("burst" if "burst" in sid or sid.endswith("_8") else "impact"),
                    "freq": 180,
                    "dur": 0.12,
                },
            )
        MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print("Updated", MANIFEST)

    return {"wavs": wav_meta, "slots": slot_paths, "panels": panels}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--sheet", type=Path, default=SHEET)
    ap.add_argument("--set", dest="set_name", default=None, help="Move-set name → {set}_swing.wav etc.")
    ap.add_argument("--no-manifest", action="store_true", help="Do not rewrite manifest.json")
    args = ap.parse_args()
    if args.set_name:
        run_move_set(
            set_name=args.set_name,
            sheet=args.sheet,
            write_manifest=not args.no_manifest,
        )
    else:
        run(sheet=args.sheet, write_manifest=not args.no_manifest)


if __name__ == "__main__":
    main()
