#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Ingest Cursor GenerateImage sheets: chroma-key #00FF00, slice 3x3, STFT->WAV, patch manifest.

Does NOT regenerate/overwrite normal_attack frames unless --also-normal.
"""

from __future__ import annotations

import json
import shutil
import struct
import wave
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "assets" / "fire_tier3" / "raw"
FRAMES = ROOT / "assets" / "fire_tier3" / "frames"
AUDIO = ROOT / "assets" / "fire_tier3" / "audio"
MANIFEST = ROOT / "assets" / "fire_tier3" / "manifest.json"
ARCHIVE = RAW / "_archive" / "pre_cursor_chroma"

# Source JPEG/PNG from GenerateImage host folder or local assets
GEN_DIR = Path(
    r"C:\Users\TrungLeQuang\.grok\agent-host-daemon\projects\d-VibeGame-2DBattle\assets"
)

SETS = {
    "idle": "idle_sheet_gen.jpg",
    "skill_1": "skill1_sheet_gen.jpg",
    "skill_2": "skill2_sheet_gen.jpg",
    "skill_3": "skill3_sheet_gen.jpg",
}

CHROMA = np.array([0, 255, 0], dtype=np.float32)
CHROMA_DIST = 95.0  # Euclidean RGB distance threshold
FOOT_MARGIN = 0.04
CANVAS_PAD = 8
ALPHA_CUTOFF = 20
SR = 22050


def chroma_key_top(arr: np.ndarray, cut: int) -> np.ndarray:
    """Knock out flat green in top region; leave bottom STFT as opaque black strip."""
    out = arr.copy()
    if out.shape[2] == 3:
        a = np.full(out.shape[:2] + (1,), 255, np.uint8)
        out = np.concatenate([out, a], axis=2)
    top = out[:cut]
    rgb = top[..., :3].astype(np.float32)
    dist = np.linalg.norm(rgb - CHROMA, axis=2)
    # Also catch near-lime / anti-aliased green fringes
    g = rgb[..., 1]
    r = rgb[..., 0]
    b = rgb[..., 2]
    greenish = (g > 140) & (g > r + 40) & (g > b + 40)
    kill = (dist < CHROMA_DIST) | greenish
    # Soft edge: reduce alpha near threshold
    soft = np.clip((CHROMA_DIST + 40 - dist) / 40.0, 0, 1)
    alpha = top[..., 3].astype(np.float32)
    alpha[kill] = 0
    fringe = (~kill) & greenish
    alpha[fringe] *= 1.0 - soft[fringe] * 0.85
    top[..., 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    # Zero RGB where fully transparent to avoid green spill in viewers
    top[top[..., 3] < ALPHA_CUTOFF, :3] = 0
    out[:cut] = top
    # Force bottom strip opaque black for STFT (keep colorful spectrogram pixels)
    bot = out[cut:]
    # If bot was green-tinted near boundary, leave as-is except ensure alpha 255
    bot[..., 3] = 255
    out[cut:] = bot
    return out


def alpha_bbox(arr: np.ndarray, pad: int = 2):
    a = arr[..., 3] > ALPHA_CUTOFF
    ys, xs = np.where(a)
    if len(xs) == 0:
        h, w = arr.shape[:2]
        return 0, 0, w, h
    h, w = arr.shape[:2]
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(w, int(xs.max()) + 1 + pad)
    y1 = min(h, int(ys.max()) + 1 + pad)
    return x0, y0, x1, y1


def place_translate(arr: np.ndarray, canvas_w: int, canvas_h: int, foot_y: int, center_x: int):
    x0, y0, x1, y1 = alpha_bbox(arr)
    crop = arr[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]
    canvas = np.zeros((canvas_h, canvas_w, 4), dtype=np.uint8)
    # Foot of crop content
    a = crop[..., 3] > ALPHA_CUTOFF
    ys, xs = np.where(a)
    if len(xs) == 0:
        return canvas, {"x": 0.5, "y": 0.95}
    local_foot_y = int(ys.max())
    local_cx = float(xs.mean())
    ox = int(round(center_x - local_cx))
    oy = int(round(foot_y - local_foot_y))
    ox = max(0, min(ox, canvas_w - cw))
    oy = max(0, min(oy, canvas_h - ch))
    # Clip paste
    pw = min(cw, canvas_w - ox)
    ph = min(ch, canvas_h - oy)
    canvas[oy : oy + ph, ox : ox + pw] = crop[:ph, :pw]
    return canvas, {
        "x": round(center_x / canvas_w, 4),
        "y": round(foot_y / canvas_h, 4),
    }


def boxes_for(idx: int, set_id: str):
    hurt = {"x": 0.34, "y": 0.28, "w": 0.32, "h": 0.58}
    hit = None
    if set_id == "idle":
        return {"hurtbox": hurt, "hitbox": None}
    if set_id == "skill_1":
        if idx in (5, 6):
            hit = {"x": 0.40, "y": 0.30, "w": 0.40, "h": 0.50, "damage": 14, "knockback": 260}
        elif idx in (3, 4):
            hit = {"x": 0.42, "y": 0.10, "w": 0.30, "h": 0.40, "damage": 8, "knockback": 120}
    elif set_id == "skill_2":
        if idx in (4, 5, 6):
            hit = {"x": 0.30, "y": 0.25, "w": 0.55, "h": 0.45, "damage": 12, "knockback": 220}
        elif idx in (2, 3):
            hit = {"x": 0.50, "y": 0.35, "w": 0.40, "h": 0.30, "damage": 8, "knockback": 140}
    elif set_id == "skill_3":
        if idx in (5, 6):
            hit = {"x": 0.18, "y": 0.20, "w": 0.64, "h": 0.55, "damage": 18, "knockback": 300}
        elif idx in (3, 4):
            hit = {"x": 0.28, "y": 0.25, "w": 0.44, "h": 0.45, "damage": 10, "knockback": 160}
    return {"hurtbox": hurt, "hitbox": hit}


def stft_image_to_wav(spec_rgba: np.ndarray, out_wav: Path, duration: float = 0.75):
    """Simple magnitude reconstruction from Inferno-like spectrogram image."""
    rgb = spec_rgba[..., :3].astype(np.float32) / 255.0
    # Energy from brightness (max channel) — ignore near-pure black
    mag = rgb.max(axis=2)
    mag = np.clip(mag - 0.05, 0, 1)
    # Flip so low freq at bottom → row 0 = low
    mag = np.flipud(mag)
    n_freq, n_time = mag.shape
    n_samples = int(SR * duration)
    t = np.arange(n_samples) / SR
    # Map time columns
    col = np.clip((t / duration * (n_time - 1)).astype(int), 0, n_time - 1)
    audio = np.zeros(n_samples, dtype=np.float32)
    # Use subset of frequency bins as oscillators
    n_osc = min(48, n_freq)
    idxs = np.linspace(0, n_freq - 1, n_osc).astype(int)
    f_low, f_high = 250.0, 9600.0
    for bi, fi in enumerate(idxs):
        # log frequency
        frac = fi / max(1, n_freq - 1)
        freq = f_low * (f_high / f_low) ** frac
        amp = mag[fi, col]
        phase = 2 * np.pi * freq * t
        audio += amp * np.sin(phase) * (0.35 / n_osc * (1.0 + 0.5 * bi / n_osc))
    # Soft noise for broadband peaks
    noise = (np.random.randn(n_samples).astype(np.float32) * mag.mean(axis=0)[col] * 0.08)
    audio += noise
    peak = np.max(np.abs(audio)) + 1e-8
    audio = 0.85 * audio / peak
    # Fade ends
    fade = int(0.01 * SR)
    if fade > 1:
        audio[:fade] *= np.linspace(0, 1, fade)
        audio[-fade:] *= np.linspace(1, 0, fade)
    pcm = (audio * 32767).astype(np.int16)
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def split_wavs(full: Path, set_id: str):
    """Split full_action into swing/impact/burst-ish thirds by amplitude envelope."""
    with wave.open(str(full), "rb") as w:
        n = w.getnframes()
        sr = w.getframerate()
        raw = w.readframes(n)
        audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
    n = len(audio)
    # thirds with overlap
    cuts = [
        ("swing", 0, int(n * 0.40)),
        ("impact", int(n * 0.30), int(n * 0.75)),
        ("burst", int(n * 0.55), n),
    ]
    for name, a, b in cuts:
        seg = audio[a:b]
        if len(seg) < 10:
            continue
        peak = np.max(np.abs(seg)) + 1e-8
        seg = (seg / peak * 30000).astype(np.int16)
        out = AUDIO / f"{set_id}_{name}.wav"
        with wave.open(str(out), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(seg.tobytes())


def process_set(set_id: str, gen_name: str) -> dict:
    src = GEN_DIR / gen_name
    if not src.exists():
        # fallback local
        src = ROOT / "assets" / gen_name
    if not src.exists():
        raise FileNotFoundError(src)

    # Archive previous sheet if replacing skill sets
    dest_png = RAW / f"{set_id}_sheet.png"
    if dest_png.exists() and set_id != "normal_attack":
        ARCHIVE.mkdir(parents=True, exist_ok=True)
        shutil.copy2(dest_png, ARCHIVE / f"{set_id}_sheet.png")

    im = Image.open(src).convert("RGBA")
    arr = np.array(im)
    h, w = arr.shape[:2]
    cut = int(round(h * 0.75))
    keyed = chroma_key_top(arr, cut)
    Image.fromarray(keyed, "RGBA").save(dest_png)
    # also webp
    Image.fromarray(keyed, "RGBA").save(RAW / f"{set_id}_sheet.webp", "WEBP", quality=95)

    combat = keyed[:cut]
    spec = keyed[cut:]
    Image.fromarray(spec, "RGBA").save(RAW / f"spectrogram_{set_id}_ref.webp", "WEBP", quality=90)

    cols = rows = 3
    cell_w, cell_h = w // cols, cut // rows

    # Measure max content size for shared canvas (translate-only)
    cells = []
    max_cw = max_ch = 0
    for r in range(rows):
        for c in range(cols):
            x0, y0 = c * cell_w, r * cell_h
            cell = combat[y0 : y0 + cell_h, x0 : x0 + cell_w].copy()
            bx0, by0, bx1, by1 = alpha_bbox(cell)
            max_cw = max(max_cw, bx1 - bx0)
            max_ch = max(max_ch, by1 - by0)
            cells.append(cell)

    canvas_w = max_cw + CANVAS_PAD * 2
    canvas_h = max_ch + CANVAS_PAD * 2 + int(max_ch * 0.08)
    canvas_w = max(canvas_w, 64)
    canvas_h = max(canvas_h, 64)
    center_x = canvas_w // 2
    foot_y = canvas_h - int(canvas_h * FOOT_MARGIN)

    out_dir = FRAMES / set_id
    if out_dir.exists() and set_id != "normal_attack":
        ARCHIVE.mkdir(parents=True, exist_ok=True)
        prev = ARCHIVE / f"frames_{set_id}"
        if prev.exists():
            shutil.rmtree(prev)
        shutil.copytree(out_dir, prev)
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    frames_meta = []
    for idx, cell in enumerate(cells):
        canvas, foot = place_translate(cell, canvas_w, canvas_h, foot_y, center_x)
        name = f"f{idx}.png"
        Image.fromarray(canvas, "RGBA").save(out_dir / name)
        boxes = boxes_for(idx, set_id)
        sfx = None
        if set_id != "idle":
            if idx in (2, 3):
                sfx = f"slot:{set_id}_swing"
            elif idx in (4, 5):
                sfx = f"slot:{set_id}_impact"
            elif idx in (6, 7):
                sfx = f"slot:{set_id}_burst"
        frames_meta.append(
            {
                "id": f"{set_id}_{idx}",
                "file": f"assets/fire_tier3/frames/{set_id}/{name}",
                "index": idx,
                "grid": {"row": idx // 3, "col": idx % 3},
                "footAnchor": foot,
                "center": {"x": 0.5, "y": 0.45},
                "hurtbox": boxes["hurtbox"],
                "hitbox": boxes["hitbox"],
                "sfx": {"onEnter": sfx, "optional": True},
            }
        )
        print(f"  {set_id} f{idx}: {canvas_w}x{canvas_h}")

    # Audio
    AUDIO.mkdir(parents=True, exist_ok=True)
    full = AUDIO / f"{set_id}_full_action.wav"
    dur = 0.55 if set_id == "idle" else 0.80
    stft_image_to_wav(spec, full, duration=dur)
    split_wavs(full, set_id)

    if set_id == "idle":
        anims = {
            "idle": {"frames": [0, 1, 2, 3, 4, 5, 6, 7, 8], "fps": 8, "loop": True},
            "burst_idle": {"frames": [0, 1, 2, 3, 4, 5, 6, 7, 8], "fps": 8, "loop": True},
        }
    elif set_id == "skill_1":
        anims = {
            "heavy": {
                "frames": [0, 1, 2, 3, 4, 5, 6, 7, 8],
                "fps": 12,
                "loop": False,
                "startup": 2,
                "active": [5, 6],
                "recovery": 2,
            }
        }
    elif set_id == "skill_2":
        anims = {
            "skill": {
                "frames": [0, 1, 2, 3, 4, 5, 6, 7, 8],
                "fps": 13,
                "loop": False,
                "startup": 2,
                "active": [3, 4, 5, 6],
                "recovery": 2,
            }
        }
    else:
        anims = {
            "burst": {
                "frames": [0, 1, 2, 3, 4, 5, 6, 7, 8],
                "fps": 11,
                "loop": False,
                "startup": 3,
                "active": [4, 5, 6],
                "recovery": 2,
            }
        }

    return {
        "id": set_id,
        "source": f"assets/fire_tier3/raw/{set_id}_sheet.png",
        "fallback": False,
        "frameSize": canvas_w,
        "grid": {"cols": 3, "rows": 3},
        "sourceRegion": {"x": 0, "y": 0, "w": w, "h": cut, "note": "top 75% chroma-keyed"},
        "placement": {"mode": "translate_only", "scale": 1.0},
        "spectrogramRef": f"assets/fire_tier3/raw/spectrogram_{set_id}_ref.webp",
        "sheetPath": f"assets/fire_tier3/raw/{set_id}_sheet.webp",
        "frameIndices": list(range(9)),
        "frames": frames_meta,
        "animations": anims,
        "chromaKey": "#00FF00",
        "generator": "cursor.GenerateImage",
    }


def patch_manifest(sets_data: dict[str, dict]) -> None:
    man = json.loads(MANIFEST.read_text(encoding="utf-8"))
    man["version"] = int(man.get("version", 3)) + 1
    move = man.setdefault("moveSets", {})
    # Keep normal_attack intact
    for sid, data in sets_data.items():
        move[sid] = data

    # Combat-level animations: idle from idle set
    combat = man.setdefault("combat", {})
    anims = combat.setdefault("animations", {})
    if "idle" in sets_data:
        anims["idle"] = {
            "moveSet": "idle",
            "frames": list(range(9)),
            "fps": 8,
            "loop": True,
        }
        anims["burst_idle"] = {
            "moveSet": "idle",
            "frames": list(range(9)),
            "fps": 8,
            "loop": True,
        }
    if "skill_1" in sets_data:
        anims["heavy"] = {
            "moveSet": "skill_1",
            "frames": list(range(9)),
            "fps": 12,
            "loop": False,
            "startup": 2,
            "active": [5, 6],
            "recovery": 2,
        }
    if "skill_2" in sets_data:
        anims["skill"] = {
            "moveSet": "skill_2",
            "frames": list(range(9)),
            "fps": 13,
            "loop": False,
            "startup": 2,
            "active": [3, 4, 5, 6],
            "recovery": 2,
        }
    if "skill_3" in sets_data:
        anims["burst"] = {
            "moveSet": "skill_3",
            "frames": list(range(9)),
            "fps": 11,
            "loop": False,
            "startup": 3,
            "active": [4, 5, 6],
            "recovery": 2,
        }

    # Audio paths
    audio = man.setdefault("audio", {})
    audio["mode"] = "wav_files"
    paths = audio.setdefault("fileSlots", {}).setdefault("paths", {})
    for sid in sets_data:
        for kind in ("swing", "impact", "burst", "full_action"):
            key = f"{sid}_{kind}"
            paths[key] = f"assets/fire_tier3/audio/{sid}_{kind}.wav"
        # map legacy slots used by combat
        if sid == "skill_1":
            paths["fire_swing_3"] = paths[f"{sid}_swing"]
            paths["fire_swing_4"] = paths[f"{sid}_impact"]
        if sid == "skill_3":
            paths["burst_on"] = paths[f"{sid}_burst"]

    raw = man.setdefault("raw", {})
    mss = raw.setdefault("moveSetSheets", {})
    for sid in sets_data:
        mss[sid] = f"assets/fire_tier3/raw/{sid}_sheet.webp"
    mss.setdefault("normal_attack", "assets/fire_tier3/raw/normal_attack_sheet.webp")

    notes = man.setdefault("classificationNotes", [])
    notes.append(
        "Cursor GenerateImage chroma #00FF00 ingest: idle + skill_1/2/3 (normal_attack kept). "
        "Post: chroma-key → RGBA, translate-only 3x3, STFT→wav."
    )
    man["frameLayoutNotes"] = man.get("frameLayoutNotes", []) + [
        "idle moveSet drives Idle/burst_idle breathing loop",
        "skill_1/2/3 replaced by Cursor chroma sheets; previous Flow sheets archived under raw/_archive/pre_cursor_chroma",
    ]

    MANIFEST.write_text(json.dumps(man, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Updated", MANIFEST)


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    results = {}
    for sid, gen in SETS.items():
        print("==", sid, "==")
        results[sid] = process_set(sid, gen)
    patch_manifest(results)
    print("DONE", list(results.keys()))


if __name__ == "__main__":
    main()
