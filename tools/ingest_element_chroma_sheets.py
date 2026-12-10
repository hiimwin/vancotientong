#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Batch ingest Cursor gens for wood_t3 / thunder_t3 / frost_talisman_t3."""

from __future__ import annotations

import json
import shutil
import wave
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
GEN_DIR = Path(
    r"C:\Users\TrungLeQuang\.grok\agent-host-daemon\projects\d-VibeGame-2DBattle\assets"
)

ELEMENTS = {
    "wood_t3": {
        "name": "Lão Tiên Mộc Linh",
        "element": "wood",
        "sets": ["idle", "skill_1", "skill_2", "skill_3"],
        "gen": {
            "idle": "wood_t3_idle_v4_gen.jpg",
            "skill_1": "wood_t3_skill_1_v4_gen.jpg",
            "skill_2": "wood_t3_skill_2_v4_gen.jpg",
            "skill_3": "wood_t3_skill_3_v4_gen.jpg",
        },
    },
    "thunder_t3": {
        "name": "Ám Lôi Kiếm Tôn",
        "element": "thunder",
        "sets": ["idle", "skill_1", "skill_2", "skill_3"],
        "gen": {
            "idle": "thunder_t3_idle_v4_gen.jpg",
            "skill_1": "thunder_t3_skill_1_v4_gen.jpg",
            "skill_2": "thunder_t3_skill_2_v4_gen.jpg",
            "skill_3": "thunder_t3_skill_3_v4_gen.jpg",
        },
    },
    "frost_talisman_t3": {
        "name": "Hàn Băng Phù Tiên",
        "element": "frost",
        "sets": ["idle", "skill_1", "skill_2", "skill_3"],
        "gen": {
            "idle": "frost_t3_idle_v4_gen.jpg",
            "skill_1": "frost_t3_skill_1_v4_gen.jpg",
            "skill_2": "frost_t3_skill_2_v4_gen.jpg",
            "skill_3": "frost_t3_skill_3_v4_gen.jpg",
        },
    },
}

CHROMA = np.array([0, 255, 0], dtype=np.float32)
CHROMA_DIST = 95.0
FOOT_MARGIN = 0.04
CANVAS_PAD = 8
ALPHA_CUTOFF = 20
SR = 22050


def chroma_key_top(arr: np.ndarray, cut: int) -> np.ndarray:
    out = arr.copy()
    if out.shape[2] == 3:
        out = np.concatenate([out, np.full(out.shape[:2] + (1,), 255, np.uint8)], axis=2)
    top = out[:cut]
    rgb = top[..., :3].astype(np.float32)
    dist = np.linalg.norm(rgb - CHROMA, axis=2)
    g, r, b = rgb[..., 1], rgb[..., 0], rgb[..., 2]
    # Bright #00FF00 chroma + dark/mid flat screen greens (~0,112,0); keep jade robe safe
    greenish = (g > 140) & (g > r + 40) & (g > b + 40)
    dark_flat_green = (
        (g > 70)
        & (g < 170)
        & (r < 50)
        & (b < 50)
        & (g > r + 45)
        & (g > b + 45)
    )
    # Fake transparency checkerboard (light/dark grey tiles) → kill
    grey_delta = (
        (np.abs(r - g) < 14)
        & (np.abs(g - b) < 14)
        & (np.abs(r - b) < 14)
    )
    checker = grey_delta & (
        ((r > 165) & (r < 235)) | ((r > 85) & (r < 155))
    )
    kill = (dist < CHROMA_DIST) | greenish | dark_flat_green | checker
    soft = np.clip((CHROMA_DIST + 40 - dist) / 40.0, 0, 1)
    alpha = top[..., 3].astype(np.float32)
    alpha[kill] = 0
    fringe = (~kill) & ((g > r + 20) & (g > b + 20) & (g > 60))
    alpha[fringe] *= 1.0 - soft[fringe] * 0.85
    top[..., 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    top[top[..., 3] < ALPHA_CUTOFF, :3] = 0
    out[:cut] = top
    out[cut:, ..., 3] = 255
    return out


def alpha_bbox(arr: np.ndarray, pad: int = 2):
    a = arr[..., 3] > ALPHA_CUTOFF
    ys, xs = np.where(a)
    if len(xs) == 0:
        h, w = arr.shape[:2]
        return 0, 0, w, h
    h, w = arr.shape[:2]
    return (
        max(0, int(xs.min()) - pad),
        max(0, int(ys.min()) - pad),
        min(w, int(xs.max()) + 1 + pad),
        min(h, int(ys.max()) + 1 + pad),
    )


def place_translate(arr, canvas_w, canvas_h, foot_y, center_x):
    x0, y0, x1, y1 = alpha_bbox(arr)
    crop = arr[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]
    canvas = np.zeros((canvas_h, canvas_w, 4), np.uint8)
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
    pw, ph = min(cw, canvas_w - ox), min(ch, canvas_h - oy)
    canvas[oy : oy + ph, ox : ox + pw] = crop[:ph, :pw]
    return canvas, {"x": round(center_x / canvas_w, 4), "y": round(foot_y / canvas_h, 4)}


def boxes_for(idx: int, set_id: str):
    hurt = {"x": 0.34, "y": 0.28, "w": 0.32, "h": 0.58}
    hit = None
    if set_id == "idle":
        return {"hurtbox": hurt, "hitbox": None}
    if set_id == "skill_1" and idx in (5, 6):
        hit = {"x": 0.40, "y": 0.30, "w": 0.40, "h": 0.50, "damage": 14, "knockback": 260}
    elif set_id == "skill_1" and idx in (3, 4):
        hit = {"x": 0.42, "y": 0.10, "w": 0.30, "h": 0.40, "damage": 8, "knockback": 120}
    elif set_id == "skill_2" and idx in (4, 5, 6):
        hit = {"x": 0.30, "y": 0.25, "w": 0.55, "h": 0.45, "damage": 12, "knockback": 220}
    elif set_id == "skill_2" and idx in (2, 3):
        hit = {"x": 0.50, "y": 0.35, "w": 0.40, "h": 0.30, "damage": 8, "knockback": 140}
    elif set_id == "skill_3" and idx in (5, 6):
        hit = {"x": 0.18, "y": 0.20, "w": 0.64, "h": 0.55, "damage": 18, "knockback": 300}
    elif set_id == "skill_3" and idx in (3, 4):
        hit = {"x": 0.28, "y": 0.25, "w": 0.44, "h": 0.45, "damage": 10, "knockback": 160}
    return {"hurtbox": hurt, "hitbox": hit}


def stft_to_wav(spec_rgba: np.ndarray, out_wav: Path, duration: float):
    rgb = spec_rgba[..., :3].astype(np.float32) / 255.0
    mag = np.clip(rgb.max(axis=2) - 0.05, 0, 1)
    mag = np.flipud(mag)
    n_freq, n_time = mag.shape
    n_samples = int(SR * duration)
    t = np.arange(n_samples) / SR
    col = np.clip((t / duration * (n_time - 1)).astype(int), 0, n_time - 1)
    audio = np.zeros(n_samples, np.float32)
    n_osc = min(48, n_freq)
    idxs = np.linspace(0, n_freq - 1, n_osc).astype(int)
    for bi, fi in enumerate(idxs):
        frac = fi / max(1, n_freq - 1)
        freq = 250.0 * (9600.0 / 250.0) ** frac
        audio += mag[fi, col] * np.sin(2 * np.pi * freq * t) * (0.35 / n_osc * (1 + 0.5 * bi / n_osc))
    audio += np.random.randn(n_samples).astype(np.float32) * mag.mean(axis=0)[col] * 0.08
    audio = 0.85 * audio / (np.max(np.abs(audio)) + 1e-8)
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


def split_wavs(full: Path, audio_dir: Path, set_id: str):
    with wave.open(str(full), "rb") as w:
        n, sr = w.getnframes(), w.getframerate()
        audio = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32)
    n = len(audio)
    for name, a, b in (
        ("swing", 0, int(n * 0.40)),
        ("impact", int(n * 0.30), int(n * 0.75)),
        ("burst", int(n * 0.55), n),
    ):
        seg = audio[a:b]
        if len(seg) < 10:
            continue
        seg = (seg / (np.max(np.abs(seg)) + 1e-8) * 30000).astype(np.int16)
        out = audio_dir / f"{set_id}_{name}.wav"
        with wave.open(str(out), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(seg.tobytes())


def anims_for(set_id: str):
    if set_id == "idle":
        return {
            "idle": {"frames": list(range(9)), "fps": 8, "loop": True},
            "burst_idle": {"frames": list(range(9)), "fps": 8, "loop": True},
        }
    if set_id == "skill_1":
        return {
            "heavy": {
                "frames": list(range(9)),
                "fps": 12,
                "loop": False,
                "startup": 2,
                "active": [5, 6],
                "recovery": 2,
            }
        }
    if set_id == "skill_2":
        return {
            "skill": {
                "frames": list(range(9)),
                "fps": 13,
                "loop": False,
                "startup": 2,
                "active": [3, 4, 5, 6],
                "recovery": 2,
            }
        }
    return {
        "burst": {
            "frames": list(range(9)),
            "fps": 11,
            "loop": False,
            "startup": 3,
            "active": [4, 5, 6],
            "recovery": 2,
        }
    }


def process_set(elem_id: str, set_id: str, gen_name: str) -> dict:
    raw = ROOT / "assets" / elem_id / "raw"
    frames_root = ROOT / "assets" / elem_id / "frames"
    audio_dir = ROOT / "assets" / elem_id / "audio"
    raw.mkdir(parents=True, exist_ok=True)
    audio_dir.mkdir(parents=True, exist_ok=True)

    src = GEN_DIR / gen_name
    if not src.exists():
        raise FileNotFoundError(src)
    # keep original gen copy in raw
    shutil.copy2(src, raw / f"{set_id}_sheet_gen.jpg")

    im = Image.open(src).convert("RGBA")
    arr = np.array(im)
    h, w = arr.shape[:2]
    cut = int(round(h * 0.75))
    keyed = chroma_key_top(arr, cut)
    dest_png = raw / f"{set_id}_sheet.png"
    Image.fromarray(keyed, "RGBA").save(dest_png)
    Image.fromarray(keyed, "RGBA").save(raw / f"{set_id}_sheet.webp", "WEBP", quality=95)
    spec = keyed[cut:]
    Image.fromarray(spec, "RGBA").save(raw / f"spectrogram_{set_id}_ref.webp", "WEBP", quality=90)

    combat = keyed[:cut]
    cell_w, cell_h = w // 3, cut // 3
    cells = []
    max_cw = max_ch = 0
    for r in range(3):
        for c in range(3):
            cell = combat[r * cell_h : (r + 1) * cell_h, c * cell_w : (c + 1) * cell_w].copy()
            bx0, by0, bx1, by1 = alpha_bbox(cell)
            max_cw = max(max_cw, bx1 - bx0)
            max_ch = max(max_ch, by1 - by0)
            cells.append(cell)

    canvas_w = max(64, max_cw + CANVAS_PAD * 2)
    canvas_h = max(64, max_ch + CANVAS_PAD * 2 + int(max_ch * 0.08))
    center_x = canvas_w // 2
    foot_y = canvas_h - int(canvas_h * FOOT_MARGIN)

    out_dir = frames_root / set_id
    if out_dir.exists():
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
                "file": f"assets/{elem_id}/frames/{set_id}/{name}",
                "index": idx,
                "grid": {"row": idx // 3, "col": idx % 3},
                "footAnchor": foot,
                "center": {"x": 0.5, "y": 0.45},
                "hurtbox": boxes["hurtbox"],
                "hitbox": boxes["hitbox"],
                "sfx": {"onEnter": sfx, "optional": True},
            }
        )
        print(f"  {elem_id}/{set_id} f{idx}: {canvas_w}x{canvas_h}")

    full = audio_dir / f"{set_id}_full_action.wav"
    stft_to_wav(spec, full, 0.55 if set_id == "idle" else 0.80)
    split_wavs(full, audio_dir, set_id)

    return {
        "id": set_id,
        "source": f"assets/{elem_id}/raw/{set_id}_sheet.png",
        "fallback": False,
        "frameSize": canvas_w,
        "grid": {"cols": 3, "rows": 3},
        "sourceRegion": {"x": 0, "y": 0, "w": w, "h": cut, "note": "top 75% chroma-keyed"},
        "placement": {"mode": "translate_only", "scale": 1.0},
        "spectrogramRef": f"assets/{elem_id}/raw/spectrogram_{set_id}_ref.webp",
        "sheetPath": f"assets/{elem_id}/raw/{set_id}_sheet.webp",
        "frameIndices": list(range(9)),
        "frames": frames_meta,
        "animations": anims_for(set_id),
        "chromaKey": "#00FF00",
        "generator": "cursor.GenerateImage",
    }


def write_manifest(elem_id: str, meta: dict, sets_data: dict):
    paths = {}
    for sid in sets_data:
        for kind in ("swing", "impact", "burst", "full_action"):
            paths[f"{sid}_{kind}"] = f"assets/{elem_id}/audio/{sid}_{kind}.wav"
    paths["burst_on"] = paths.get("skill_3_burst", paths.get("skill_3_full_action"))

    man = {
        "id": elem_id,
        "name": meta["name"],
        "element": meta["element"],
        "tier": 3,
        "version": 1,
        "reference": f"assets/{elem_id}/raw/reference_tier3.jpg",
        "inputMap": {
            "LightAttack": {"moveSet": "skill_1", "anim": "heavy", "note": "no normal_attack yet; light uses skill_1"},
            "HeavyAttack": {"moveSet": "skill_1", "anim": "heavy"},
            "Skill": {"moveSet": "skill_2", "anim": "skill"},
            "Burst": {"moveSet": "skill_3", "anim": "burst"},
        },
        "raw": {
            "reference": f"assets/{elem_id}/raw/reference_tier3.jpg",
            "moveSetSheets": {
                sid: f"assets/{elem_id}/raw/{sid}_sheet.webp" for sid in sets_data
            },
        },
        "moveSets": sets_data,
        "combat": {
            "animations": {
                "idle": {"moveSet": "idle", "frames": list(range(9)), "fps": 8, "loop": True},
                "burst_idle": {"moveSet": "idle", "frames": list(range(9)), "fps": 8, "loop": True},
                "move": {"moveSet": "idle", "frames": [0, 1, 2], "fps": 10, "loop": True},
                "light": {
                    "moveSet": "skill_1",
                    "frames": list(range(9)),
                    "fps": 12,
                    "loop": False,
                    "startup": 2,
                    "active": [5, 6],
                    "recovery": 2,
                },
                "heavy": {
                    "moveSet": "skill_1",
                    "frames": list(range(9)),
                    "fps": 12,
                    "loop": False,
                    "startup": 2,
                    "active": [5, 6],
                    "recovery": 2,
                },
                "skill": {
                    "moveSet": "skill_2",
                    "frames": list(range(9)),
                    "fps": 13,
                    "loop": False,
                    "startup": 2,
                    "active": [3, 4, 5, 6],
                    "recovery": 2,
                },
                "burst": {
                    "moveSet": "skill_3",
                    "frames": list(range(9)),
                    "fps": 11,
                    "loop": False,
                    "startup": 3,
                    "active": [4, 5, 6],
                    "recovery": 2,
                },
                "block": {"moveSet": "idle", "frames": [0], "fps": 1, "loop": True},
                "hit": {"moveSet": "idle", "frames": [2, 0], "fps": 10, "loop": False},
                "dash": {"moveSet": "idle", "frames": [1, 2], "fps": 14, "loop": False},
            }
        },
        "audio": {
            "mode": "wav_files",
            "enabledDefault": True,
            "fileSlots": {"paths": paths},
        },
        "stats": {
            "hp": 100,
            "mp": 80,
            "moveSpeed": 160,
            "dashSpeed": 420,
            "dashDuration": 0.16,
            "burst": {"duration": 6.0, "damageMul": 1.45, "speedMul": 1.25, "mpCost": 35},
        },
        "notes": [
            "Generated via cursor.GenerateImage once per move set; chroma #00FF00 → RGBA",
            "Tier-3 reference is the rightmost design in reference_tier3.jpg",
        ],
    }
    out = ROOT / "assets" / elem_id / "manifest.json"
    out.write_text(json.dumps(man, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Wrote", out)


def main():
    summary = {}
    for elem_id, meta in ELEMENTS.items():
        print("====", elem_id, "====")
        sets_data = {}
        for sid in meta["sets"]:
            sets_data[sid] = process_set(elem_id, sid, meta["gen"][sid])
        write_manifest(elem_id, meta, sets_data)
        summary[elem_id] = list(sets_data.keys())
    print("DONE", summary)


if __name__ == "__main__":
    main()
