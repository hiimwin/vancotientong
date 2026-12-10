#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Ingest Cursor VFX gens for fire/wood/thunder/frost → RGBA, 3x3 frames, WAV, manifest.vfx."""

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

VFX_SETS = {
    "fire_tier3": {
        "element": "fire",
        "gen": {
            "skill_1": "fire_t3_vfx_skill_1_gen.jpg",
            "skill_2": "fire_t3_vfx_skill_2_gen.jpg",
            "skill_3": "fire_t3_vfx_skill_3_gen.jpg",
        },
        "palette": "fire red/orange/yellow only",
    },
    "wood_t3": {
        "element": "wood",
        "gen": {
            "skill_1": "wood_t3_vfx_skill_1_gen.jpg",
            "skill_2": "wood_t3_vfx_skill_2_gen.jpg",
            "skill_3": "wood_t3_vfx_skill_3_gen.jpg",
        },
        "palette": "jade green / leaf / root only",
    },
    "thunder_t3": {
        "element": "thunder",
        "gen": {
            "skill_1": "thunder_t3_vfx_skill_1_gen.jpg",
            "skill_2": "thunder_t3_vfx_skill_2_gen.jpg",
            "skill_3": "thunder_t3_vfx_skill_3_gen.jpg",
        },
        "palette": "purple-white lightning only",
    },
    "frost_talisman_t3": {
        "element": "frost",
        "gen": {
            "skill_1": "frost_vfx_s1_particles_only.jpg",
            "skill_2": "frost_t3_vfx_skill_2_gen.jpg",
            "skill_3": "frost_t3_vfx_skill_3_gen.jpg",
        },
        "palette": "ice cyan / white / blue seals only",
    },
}

CHROMA = np.array([0, 255, 0], dtype=np.float32)
CHROMA_DIST = 95.0
FOOT_MARGIN = 0.08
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
    greenish = (g > 140) & (g > r + 40) & (g > b + 40)
    dark_flat_green = (
        (g > 70) & (g < 170) & (r < 50) & (b < 50) & (g > r + 45) & (g > b + 45)
    )
    grey_delta = (np.abs(r - g) < 14) & (np.abs(g - b) < 14) & (np.abs(r - b) < 14)
    checker = grey_delta & (((r > 165) & (r < 235)) | ((r > 85) & (r < 155)))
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
        return canvas, {"x": 0.35, "y": 0.85}
    local_foot_y = int(ys.max())
    local_cx = float(xs.min() + (xs.max() - xs.min()) * 0.25)  # bias origin left (caster side)
    ox = int(round(center_x - local_cx))
    oy = int(round(foot_y - local_foot_y))
    ox = max(0, min(ox, canvas_w - cw))
    oy = max(0, min(oy, canvas_h - ch))
    pw, ph = min(cw, canvas_w - ox), min(ch, canvas_h - oy)
    canvas[oy : oy + ph, ox : ox + pw] = crop[:ph, :pw]
    return canvas, {
        "x": round(center_x / canvas_w, 4),
        "y": round(foot_y / canvas_h, 4),
    }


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
        audio += mag[fi, col] * np.sin(2 * np.pi * freq * t) * (
            0.35 / n_osc * (1 + 0.5 * bi / n_osc)
        )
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
        out = audio_dir / f"vfx_{set_id}_{name}.wav"
        with wave.open(str(out), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(seg.tobytes())


def process_vfx(elem_id: str, set_id: str, gen_name: str) -> dict:
    raw_vfx = ROOT / "assets" / elem_id / "raw" / "vfx"
    frames_root = ROOT / "assets" / elem_id / "frames" / "vfx" / set_id
    audio_dir = ROOT / "assets" / elem_id / "audio"
    raw_vfx.mkdir(parents=True, exist_ok=True)
    audio_dir.mkdir(parents=True, exist_ok=True)

    src = GEN_DIR / gen_name
    if not src.exists():
        raise FileNotFoundError(src)
    shutil.copy2(src, raw_vfx / f"{set_id}_sheet_gen.jpg")

    im = Image.open(src).convert("RGBA")
    arr = np.array(im)
    h, w = arr.shape[:2]
    cut = int(round(h * 0.75))
    keyed = chroma_key_top(arr, cut)
    dest_png = raw_vfx / f"vfx_{set_id}_sheet.png"
    Image.fromarray(keyed, "RGBA").save(dest_png)
    Image.fromarray(keyed, "RGBA").save(raw_vfx / f"vfx_{set_id}_sheet.webp", "WEBP", quality=95)
    spec = keyed[cut:]
    Image.fromarray(spec, "RGBA").save(
        raw_vfx / f"spectrogram_vfx_{set_id}_ref.webp", "WEBP", quality=90
    )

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
    # Origin bias: caster on left third, travel right toward enemy
    center_x = int(canvas_w * 0.32)
    foot_y = canvas_h - int(canvas_h * FOOT_MARGIN)

    if frames_root.exists():
        shutil.rmtree(frames_root)
    frames_root.mkdir(parents=True, exist_ok=True)

    frames_meta = []
    for idx, cell in enumerate(cells):
        canvas, anchor = place_translate(cell, canvas_w, canvas_h, foot_y, center_x)
        name = f"f{idx}.png"
        Image.fromarray(canvas, "RGBA").save(frames_root / name)
        frames_meta.append(
            {
                "id": f"vfx_{set_id}_{idx}",
                "file": f"assets/{elem_id}/frames/vfx/{set_id}/{name}",
                "index": idx,
                "grid": {"row": idx // 3, "col": idx % 3},
                "anchor": anchor,
                "direction": "right",
            }
        )
        print(f"  {elem_id}/vfx/{set_id} f{idx}: {canvas_w}x{canvas_h}")

    full = audio_dir / f"vfx_{set_id}_full_action.wav"
    stft_to_wav(spec, full, 0.80)
    split_wavs(full, audio_dir, set_id)

    return {
        "id": f"vfx_{set_id}",
        "skill": set_id,
        "source": f"assets/{elem_id}/raw/vfx/vfx_{set_id}_sheet.png",
        "sheetPath": f"assets/{elem_id}/raw/vfx/vfx_{set_id}_sheet.webp",
        "spectrogramRef": f"assets/{elem_id}/raw/vfx/spectrogram_vfx_{set_id}_ref.webp",
        "frameSize": canvas_w,
        "frameHeight": canvas_h,
        "grid": {"cols": 3, "rows": 3},
        "direction": "rightward_toward_enemy",
        "sync": {"withMoveSet": set_id, "frameLock": True},
        "draw": {
            "imageSmoothingEnabled": False,
            "worldSize": 128,
            "offsetX": 28,
            "offsetY": -18,
            "blend": "source-over",
        },
        "frameIndices": list(range(9)),
        "frames": frames_meta,
        "animations": {
            "play": {
                "frames": list(range(9)),
                "fps": 12,
                "loop": False,
            }
        },
        "audio": {
            "full": f"assets/{elem_id}/audio/vfx_{set_id}_full_action.wav",
            "swing": f"assets/{elem_id}/audio/vfx_{set_id}_swing.wav",
            "impact": f"assets/{elem_id}/audio/vfx_{set_id}_impact.wav",
            "burst": f"assets/{elem_id}/audio/vfx_{set_id}_burst.wav",
        },
        "chromaKey": "#00FF00",
        "generator": "cursor.GenerateImage",
    }


def patch_manifest(elem_id: str, meta: dict, vfx_data: dict):
    path = ROOT / "assets" / elem_id / "manifest.json"
    man = json.loads(path.read_text(encoding="utf-8"))
    man["vfx"] = {
        "enabled": True,
        "imageSmoothingEnabled": False,
        "note": f"Skill VFX locked to element palette ({meta['palette']}); travels right toward enemy",
        "bySkill": vfx_data,
        "skillMap": {
            "heavy": "skill_1",
            "skill": "skill_2",
            "burst": "skill_3",
            "light": "skill_1" if elem_id != "fire_tier3" else None,
        },
    }
    # Keep raw paths discoverable
    raw = man.setdefault("raw", {})
    raw["vfxSheets"] = {
        sid: f"assets/{elem_id}/raw/vfx/vfx_{sid}_sheet.webp" for sid in vfx_data
    }
    # Audio slots
    audio = man.setdefault("audio", {})
    slots = audio.setdefault("fileSlots", {}).setdefault("paths", {})
    for sid, data in vfx_data.items():
        for kind in ("swing", "impact", "burst", "full_action"):
            key = f"vfx_{sid}_{kind}" if kind != "full_action" else f"vfx_{sid}_full_action"
            slots[key] = data["audio"].get(
                kind if kind != "full_action" else "full",
                f"assets/{elem_id}/audio/vfx_{sid}_{kind}.wav",
            )

    # Link each moveSet skill to its VFX id
    for sid, data in vfx_data.items():
        ms = man.get("moveSets", {}).get(sid)
        if isinstance(ms, dict):
            ms["vfx"] = data["id"]
            ms["vfxRef"] = f"vfx.bySkill.{sid}"

    man["version"] = int(man.get("version") or 1) + 1
    path.write_text(json.dumps(man, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Patched", path)


def main():
    summary = {}
    for elem_id, meta in VFX_SETS.items():
        print("====", elem_id, "VFX ====")
        vfx_data = {}
        for sid, gen in meta["gen"].items():
            vfx_data[sid] = process_vfx(elem_id, sid, gen)
        patch_manifest(elem_id, meta, vfx_data)
        summary[elem_id] = list(vfx_data.keys())
    print("DONE", summary)


if __name__ == "__main__":
    main()
