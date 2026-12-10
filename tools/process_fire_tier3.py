#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Slice fire_tier3 combat sheets (multi move-set) + lineup into game-ready frames."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "assets" / "fire_tier3" / "raw"
FRAMES = ROOT / "assets" / "fire_tier3" / "frames"
UI = ROOT / "assets" / "fire_tier3" / "ui"
AUDIO = ROOT / "assets" / "fire_tier3" / "audio"
MANIFEST = ROOT / "assets" / "fire_tier3" / "manifest.json"

LINEUP = RAW / "cultivator_sheet_alt.webp"

# Preferred raw sheet names (newest Downloads / Flow imports)
MOVE_SET_SHEETS: dict[str, Path] = {
    "normal_attack": RAW / "normal_attack_sheet.png",
    "skill_1": RAW / "skill_1_sheet.png",
    "skill_2": RAW / "skill_2_sheet.png",
    "skill_3": RAW / "skill_3_sheet.png",
}

# Fallbacks when a set sheet is missing (temporary — confirm with user)
FALLBACK_SET = {
    "skill_2": "skill_1",
    "skill_3": "skill_1",
}

PORTRAIT_SIZE = 256
ALPHA_CUTOFF = 24
FOOT_MARGIN = 0.04
CANVAS_PAD = 8

# Optional forced flips (legacy). Prefer auto face-right detection per cell.
FORCE_FLIP_H_LOCAL_INDICES: frozenset[int] = frozenset()
# Auto-flip when bright/content mass leans LEFT of crop center (left-facing art).
AUTO_FACE_RIGHT = True
FACE_BIAS_MARGIN = 0.04  # require clear left bias before flipping

# Input → move set / anim mapping (documented in manifest)
INPUT_MAP = {
    "LightAttack": "normal_attack",
    "HeavyAttack": "skill_1",
    "Skill": "skill_2",
    "Burst": "skill_3",  # burst state kept; plays skill_3 anim + sfx
}


def ensure_dirs() -> None:
    for name in MOVE_SET_SHEETS:
        (FRAMES / name).mkdir(parents=True, exist_ok=True)
    UI.mkdir(parents=True, exist_ok=True)
    AUDIO.mkdir(parents=True, exist_ok=True)


def to_rgba(img: Image.Image) -> Image.Image:
    return img.convert("RGBA")


def remove_near_black_bg(arr: np.ndarray, thr: int = 28) -> np.ndarray:
    out = arr.copy()
    rgb = out[..., :3].astype(np.int16)
    a = out[..., 3].astype(np.int16)
    lum = rgb.max(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    near_black = (lum < thr) & (sat < 18)
    near_white = (rgb.min(axis=2) > 235) & (sat < 12)
    # parchment / grey studio (new Nano3 sheets)
    near_grey = (sat < 14) & (lum > 90) & (lum < 210) & (np.abs(rgb[..., 0] - rgb[..., 1]) < 12) & (
        np.abs(rgb[..., 1] - rgb[..., 2]) < 12
    )
    kill = near_black | near_white | near_grey
    a[kill] = 0
    out[..., 3] = a.astype(np.uint8)
    out[..., 3] = np.where(out[..., 3] < ALPHA_CUTOFF, 0, out[..., 3])
    return out


def alpha_bbox(arr: np.ndarray, pad: int = 2) -> tuple[int, int, int, int]:
    a = arr[..., 3] > ALPHA_CUTOFF
    ys, xs = np.where(a)
    if len(xs) == 0:
        h, w = arr.shape[:2]
        return 0, 0, w, h
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    h, w = arr.shape[:2]
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(w, x1 + pad)
    y1 = min(h, y1 + pad)
    return x0, y0, x1, y1


def foot_in_crop(crop: np.ndarray) -> tuple[float, float]:
    a = crop[..., 3] > ALPHA_CUTOFF
    ys, xs = np.where(a)
    if len(xs) == 0:
        h, w = crop.shape[:2]
        return w / 2.0, h - 1.0
    return float(xs.mean()), float(ys.max())


def extract_sprite(arr: np.ndarray) -> dict:
    x0, y0, x1, y1 = alpha_bbox(arr)
    crop = arr[y0:y1, x0:x1].copy()
    fx, fy = foot_in_crop(crop)
    return {"crop": crop, "foot": (fx, fy)}


def flip_sprite_h(sp: dict) -> dict:
    """Horizontal flip of sprite crop; remaps foot so placement stays grounded."""
    crop = np.ascontiguousarray(np.fliplr(sp["crop"]))
    fx, fy = sp["foot"]
    cw = crop.shape[1]
    return {"crop": crop, "foot": (float(cw - 1 - fx), fy)}


def faces_left(sp: dict) -> bool:
    """Left-facing if the hottest VFX tip lies clearly left of the foot."""
    crop = sp["crop"]
    a = crop[..., 3] > ALPHA_CUTOFF
    if not np.any(a):
        return False
    rgb = crop[..., :3].astype(np.float32)
    warm = np.clip(rgb[..., 0] * 1.35 + rgb[..., 1] * 0.55 - rgb[..., 2] * 0.4, 0, None)
    warm = np.where(a, warm, 0.0)
    # Prefer the hottest 8% of lit pixels as the attack tip / face cue
    lit = warm[warm > 0]
    if lit.size == 0:
        return False
    thr = float(np.percentile(lit, 92))
    ys, xs = np.where(warm >= thr)
    if len(xs) == 0:
        return False
    tip_x = float(np.average(xs, weights=warm[ys, xs]))
    fx, _fy = sp["foot"]
    return tip_x < (fx - crop.shape[1] * FACE_BIAS_MARGIN)


def canvas_meta(canvas: np.ndarray) -> dict:
    size = canvas.shape[0]
    a = canvas[..., 3] > ALPHA_CUTOFF
    ys, xs = np.where(a)
    if len(xs):
        foot_x = float(xs.mean())
        foot_y = float(ys.max())
        cx = float(xs.mean())
        cy = float(ys.mean())
        content = {
            "x": int(xs.min()),
            "y": int(ys.min()),
            "w": int(xs.max() - xs.min() + 1),
            "h": int(ys.max() - ys.min() + 1),
        }
    else:
        foot_x = foot_y = cx = cy = size / 2
        content = {"x": 0, "y": 0, "w": 0, "h": 0}
    return {
        "footAnchor": {"x": round(foot_x / size, 4), "y": round(foot_y / size, 4)},
        "center": {"x": round(cx / size, 4), "y": round(cy / size, 4)},
        "contentBox": content,
    }


def place_uniform(sprites: list[dict]) -> tuple[list[np.ndarray], list[dict], int]:
    """Paste each sprite WITHOUT resizing — translate-only shared foot anchor."""
    max_left = max_right = max_above = max_below = 0.0
    for sp in sprites:
        crop = sp["crop"]
        fx, fy = sp["foot"]
        ch, cw = crop.shape[:2]
        max_left = max(max_left, fx)
        max_right = max(max_right, cw - fx)
        max_above = max(max_above, fy)
        max_below = max(max_below, (ch - 1) - fy)

    need_w = int(np.ceil(max_left + max_right)) + CANVAS_PAD * 2
    need_h = int(np.ceil(max_above + max_below)) + CANVAS_PAD * 2
    size = max(need_w, need_h, 1)

    foot_x = size / 2.0
    foot_y = size - max(CANVAS_PAD, int(round(size * FOOT_MARGIN))) - 1
    if foot_y - max_above < CANVAS_PAD:
        foot_y = CANVAS_PAD + max_above
    if foot_y + max_below >= size - CANVAS_PAD:
        foot_y = min(foot_y, size - CANVAS_PAD - 1 - max_below)

    canvases: list[np.ndarray] = []
    metas: list[dict] = []
    for sp in sprites:
        crop = sp["crop"]
        fx, fy = sp["foot"]
        ch, cw = crop.shape[:2]
        canvas = np.zeros((size, size, 4), dtype=np.uint8)
        ox = int(round(foot_x - fx))
        oy = int(round(foot_y - fy))
        src_x0 = max(0, -ox)
        src_y0 = max(0, -oy)
        src_x1 = min(cw, size - ox)
        src_y1 = min(ch, size - oy)
        if src_x1 > src_x0 and src_y1 > src_y0:
            dst_x0 = ox + src_x0
            dst_y0 = oy + src_y0
            canvas[dst_y0 : dst_y0 + (src_y1 - src_y0), dst_x0 : dst_x0 + (src_x1 - src_x0)] = crop[
                src_y0:src_y1, src_x0:src_x1
            ]
        meta = canvas_meta(canvas)
        meta["footAnchor"] = {
            "x": round(foot_x / size, 4),
            "y": round(foot_y / size, 4),
        }
        canvases.append(canvas)
        metas.append(meta)
    return canvases, metas, size


def place_on_canvas_scaled(arr: np.ndarray, size: int = PORTRAIT_SIZE) -> tuple[np.ndarray, dict]:
    sp = extract_sprite(arr)
    crop = sp["crop"]
    ch, cw = crop.shape[:2]
    scale = min((size * 0.92) / max(cw, 1), (size * 0.90) / max(ch, 1))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    pil = Image.fromarray(crop, "RGBA").resize((nw, nh), Image.Resampling.LANCZOS)
    scaled = np.array(pil)
    canvas = np.zeros((size, size, 4), dtype=np.uint8)
    ox = (size - nw) // 2
    oy = size - nh - int(size * 0.04)
    oy = max(0, min(oy, size - nh))
    canvas[oy : oy + nh, ox : ox + nw] = scaled
    return canvas, canvas_meta(canvas)


def boxes_for_frame(idx: int, damage_mul: float = 1.0) -> dict:
    hurt = {"x": 0.34, "y": 0.28, "w": 0.32, "h": 0.58}
    hit = None
    attack_like = {3, 4, 5, 6, 7, 8}
    if idx in attack_like:
        if idx in (4, 5, 7):
            hit = {
                "x": 0.52,
                "y": 0.34,
                "w": 0.42,
                "h": 0.28,
                "damage": int(round(8 * damage_mul)),
                "knockback": int(round(180 * damage_mul)),
            }
        elif idx in (3, 6):
            hit = {
                "x": 0.48,
                "y": 0.36,
                "w": 0.30,
                "h": 0.26,
                "damage": int(round(5 * damage_mul)),
                "knockback": int(round(90 * damage_mul)),
            }
        else:
            hit = {
                "x": 0.46,
                "y": 0.40,
                "w": 0.28,
                "h": 0.24,
                "damage": int(round(6 * damage_mul)),
                "knockback": int(round(120 * damage_mul)),
            }
    if idx == 8:
        hit = {
            "x": 0.20,
            "y": 0.55,
            "w": 0.62,
            "h": 0.30,
            "damage": int(round(14 * damage_mul)),
            "knockback": int(round(260 * damage_mul)),
        }
        hurt = {"x": 0.30, "y": 0.34, "w": 0.36, "h": 0.52}
    return {"hurtbox": hurt, "hitbox": hit}


def resolve_sheet(set_name: str) -> tuple[Path | None, str | None, bool]:
    """Return (path, source_note, is_fallback)."""
    preferred = MOVE_SET_SHEETS[set_name]
    if preferred.exists():
        return preferred, str(preferred.relative_to(ROOT)).replace("\\", "/"), False
    # legacy single combat sheet
    legacy = RAW / "cultivator_sprite_sheet.png"
    legacy_webp = RAW / "cultivator_sprite_sheet.webp"
    if set_name == "normal_attack":
        if legacy.exists():
            return legacy, str(legacy.relative_to(ROOT)).replace("\\", "/"), False
        if legacy_webp.exists():
            return legacy_webp, str(legacy_webp.relative_to(ROOT)).replace("\\", "/"), False
    fb = FALLBACK_SET.get(set_name)
    if fb:
        path, note, _ = resolve_sheet(fb)
        if path:
            return path, f"FALLBACK->{fb} ({note})", True
    return None, None, False


def slice_move_set(set_name: str, global_index_base: int, damage_mul: float = 1.0) -> dict | None:
    sheet, source_note, is_fallback = resolve_sheet(set_name)
    if sheet is None:
        print(f"  SKIP {set_name}: no sheet")
        return None

    print(f"== {set_name} ==")
    print(f"  source: {source_note} fallback={is_fallback}")
    img = to_rgba(Image.open(sheet))
    w, h = img.size
    combat_h = int(round(h * 0.75))
    combat = img.crop((0, 0, w, combat_h))
    spec = img.crop((0, combat_h, w, h))
    spec_path = RAW / f"spectrogram_{set_name}_ref.webp"
    spec.save(spec_path, "WEBP", quality=90)

    # Also keep webp copy of raw for tooling that expects it
    webp_out = RAW / f"{set_name}_sheet.webp"
    if sheet.suffix.lower() != ".webp":
        img.save(webp_out, "WEBP", quality=92)

    cols, rows = 3, 3
    cell_w, cell_h = w // cols, combat_h // rows

    sprites: list[dict] = []
    grid_meta: list[tuple[int, int, int]] = []
    for r in range(rows):
        for c in range(cols):
            idx = r * cols + c
            x0, y0 = c * cell_w, r * cell_h
            cell = combat.crop((x0, y0, x0 + cell_w, y0 + cell_h))
            arr = remove_near_black_bg(np.array(cell))
            sp = extract_sprite(arr)
            do_flip = idx in FORCE_FLIP_H_LOCAL_INDICES
            if AUTO_FACE_RIGHT and faces_left(sp):
                do_flip = True
            if do_flip:
                sp = flip_sprite_h(sp)
                print(f"  flip-H local {idx} (face-right)")
            sprites.append(sp)
            grid_meta.append((idx, r, c))

    canvases, metas, frame_size = place_uniform(sprites)
    out_dir = FRAMES / set_name
    # clear old frames in set dir
    for old in out_dir.glob("f*.png"):
        old.unlink()

    frames_meta = []
    for (idx, r, c), canvas, meta in zip(grid_meta, canvases, metas):
        name = f"f{idx}.png"
        Image.fromarray(canvas, "RGBA").save(out_dir / name, "PNG")
        boxes = boxes_for_frame(idx, damage_mul=damage_mul)
        gidx = global_index_base + idx
        # SFX slot names per set
        sfx_enter = None
        if idx in (3, 6):
            sfx_enter = f"slot:{set_name}_swing"
        elif idx in (4, 5, 7):
            sfx_enter = f"slot:{set_name}_impact"
        elif idx == 8:
            sfx_enter = f"slot:{set_name}_burst"
        entry = {
            "id": f"{set_name}_{idx}",
            "set": set_name,
            "file": f"assets/fire_tier3/frames/{set_name}/{name}",
            "index": gidx,
            "localIndex": idx,
            "grid": {"row": r, "col": c},
            "frameSize": frame_size,
            "footAnchor": meta["footAnchor"],
            "center": meta["center"],
            "hurtbox": boxes["hurtbox"],
            "hitbox": boxes["hitbox"],
            "sfx": {"onEnter": sfx_enter, "optional": True},
        }
        frames_meta.append(entry)
        print(f"  {set_name}/f{idx}.png ({frame_size}x{frame_size})")

    return {
        "id": set_name,
        "source": source_note,
        "fallback": is_fallback,
        "frameSize": frame_size,
        "grid": {"cols": 3, "rows": 3},
        "sourceRegion": {"x": 0, "y": 0, "w": w, "h": combat_h, "note": "top 75% of sheet"},
        "placement": {
            "mode": "translate_only",
            "scale": 1.0,
            "note": "native pixel scale; shared foot ground line + horizontal center",
        },
        "spectrogramRef": str(spec_path.relative_to(ROOT)).replace("\\", "/"),
        "localFrames": frames_meta,
        "sheetPath": str((webp_out if webp_out.exists() else sheet).relative_to(ROOT)).replace("\\", "/"),
    }


def slice_lineup() -> dict:
    if not LINEUP.exists():
        print("WARN: lineup sheet missing")
        return {"tiers": [], "burstUnlockTier": 3}
    img = to_rgba(Image.open(LINEUP))
    arr = remove_near_black_bg(np.array(img), thr=20)
    rgb = arr[..., :3].astype(np.int16)
    near_white = (rgb.min(axis=2) > 220) & ((rgb.max(axis=2) - rgb.min(axis=2)) < 18)
    arr[..., 3] = np.where(near_white, 0, arr[..., 3])

    w = arr.shape[1]
    thirds = [0, w // 3, 2 * w // 3, w]
    tiers = []
    labels = ["tier1", "tier2", "tier3"]
    for i, label in enumerate(labels):
        x0, x1 = thirds[i], thirds[i + 1]
        cell = arr[:, x0:x1]
        canvas, meta = place_on_canvas_scaled(cell, PORTRAIT_SIZE)
        name = f"{label}_portrait.png"
        Image.fromarray(canvas, "RGBA").save(UI / name, "PNG")
        icon = Image.fromarray(canvas, "RGBA").resize((64, 64), Image.Resampling.NEAREST)
        icon_name = f"{label}_icon.png"
        icon.save(UI / icon_name, "PNG")
        tiers.append(
            {
                "id": label,
                "rank": i + 1,
                "portrait": f"assets/fire_tier3/ui/{name}",
                "icon": f"assets/fire_tier3/ui/{icon_name}",
                "footAnchor": meta["footAnchor"],
            }
        )
        print(f"  ui {label}: {name}")
    return {"tiers": tiers, "burstUnlockTier": 3}


def build_animations(set_offsets: dict[str, int], present: set[str]) -> dict:
    def off(name: str) -> int:
        return set_offsets[name]

    na = off("normal_attack")
    s1 = off("skill_1") if "skill_1" in present else na
    s2 = off("skill_2") if "skill_2" in present else s1
    s3 = off("skill_3") if "skill_3" in present else s1

    return {
        "idle": {
            "set": "normal_attack",
            "frames": [na + 0, na + 1],
            "fps": 3,
            "loop": True,
            "note": "Calm guard — top-row frames only",
        },
        "move": {
            "set": "normal_attack",
            "frames": [na + 1, na + 2, na + 0],
            "fps": 10,
            "loop": True,
        },
        "light": {
            "set": "normal_attack",
            "frames": [na + 3, na + 4, na + 5],
            "fps": 14,
            "loop": False,
            "startup": 1,
            "active": [1],
            "recovery": 1,
            "sfx": {"startup": "slot:normal_attack_swing", "active": "slot:normal_attack_impact"},
        },
        "heavy": {
            "set": "skill_1",
            "frames": [s1 + 3, s1 + 4, s1 + 5, s1 + 6, s1 + 7, s1 + 8],
            "fps": 12,
            "loop": False,
            "startup": 1,
            "active": [1, 2, 3],
            "recovery": 1,
            "sfx": {
                "startup": "slot:skill_1_swing",
                "active": "slot:skill_1_impact",
                "finish": "slot:skill_1_burst",
            },
        },
        "skill": {
            "set": "skill_2",
            "frames": [s2 + 0, s2 + 3, s2 + 4, s2 + 5, s2 + 7, s2 + 8],
            "fps": 11,
            "loop": False,
            "startup": 1,
            "active": [2, 3],
            "recovery": 1,
            "sfx": {
                "startup": "slot:skill_2_swing",
                "active": "slot:skill_2_impact",
                "finish": "slot:skill_2_burst",
            },
        },
        "block": {"set": "normal_attack", "frames": [na + 0], "fps": 1, "loop": True},
        "hit": {"set": "normal_attack", "frames": [na + 2, na + 0], "fps": 10, "loop": False},
        "dash": {"set": "normal_attack", "frames": [na + 1, na + 2], "fps": 16, "loop": False},
        "burst": {
            "set": "skill_3",
            "frames": [s3 + 0, s3 + 3, s3 + 4, s3 + 5, s3 + 6, s3 + 7, s3 + 8],
            "fps": 12,
            "loop": False,
            "sfx": {"onEnter": "slot:skill_3_burst"},
            "note": "Burst state uses skill_3 anim+sfx; keeps burst timer/buffs",
        },
        "burst_idle": {
            "set": "normal_attack",
            "frames": [na + 0, na + 1],
            "fps": 4,
            "loop": True,
            "note": "Calm aura idle — never use swing frames while standing",
        },
    }


def main() -> None:
    ensure_dirs()

    # Legacy combat/burst were identical copies of the normal_attack sheet.
    # Canonical sets are normal_attack / skill_1 / skill_2 / skill_3.
    # Burst *state* reuses skill_3 (or normal_attack for burst_idle) + in-engine aura.
    archive = RAW / "_archive" / "frames_prev"
    for legacy in ("combat", "burst"):
        d = FRAMES / legacy
        if d.exists():
            if any(d.iterdir()):
                archive.mkdir(parents=True, exist_ok=True)
                dest = archive / legacy
                if dest.exists():
                    shutil.rmtree(dest)
                shutil.copytree(d, dest)
                print(f"archived frames/{legacy} -> {dest}")
            shutil.rmtree(d)
            print(f"removed legacy frames/{legacy} (use move-set folders)")

    damage = {
        "normal_attack": 1.0,
        "skill_1": 1.15,
        "skill_2": 1.25,
        "skill_3": 1.4,
    }

    move_sets: dict[str, dict] = {}
    all_frames: list[dict] = []
    set_offsets: dict[str, int] = {}
    base = 0
    for name in ("normal_attack", "skill_1", "skill_2", "skill_3"):
        result = slice_move_set(name, base, damage_mul=damage[name])
        if not result:
            continue
        local = result.pop("localFrames")
        # Remap local index → global already stored as index
        set_offsets[name] = base
        all_frames.extend(local)
        move_sets[name] = {
            **result,
            "frameIndices": [base + i for i in range(9)],
        }
        base += 9

    if "normal_attack" not in move_sets:
        raise SystemExit("normal_attack sheet required")

    print("== lineup ==")
    ui = slice_lineup()

    present = set(move_sets.keys())
    # Mark fallback sets in move_sets
    visual = {
        "normal_attack": "slash/swing arcs (Flow L->R panel 1)",
        "skill_1": "thrust/lunge cones (Flow L->R panel 2)",
        "skill_2": "elongated projectile/shot (Flow L->R panel 3)",
        "skill_3": "dragon cast/summon (Flow L->R panel 4 / cache)",
    }
    classification_notes = []
    for name, ms in move_sets.items():
        label = visual.get(name, name)
        if ms.get("fallback"):
            classification_notes.append(
                f"{name} [{label}]: FALLBACK — {ms['source']}"
            )
        else:
            classification_notes.append(f"{name} [{label}]: {ms['source']}")

    anims = build_animations(set_offsets, present)
    primary_size = move_sets["normal_attack"]["frameSize"]

    file_slots: dict[str, str] = {}
    audio_slots: dict[str, dict] = {
        "dash": {"kind": "whoosh", "freq": 320, "dur": 0.08},
        "block": {"kind": "tick", "freq": 420, "dur": 0.05},
        "hit": {"kind": "impact", "freq": 110, "dur": 0.12},
        "burst_on": {"kind": "burst", "freq": 70, "dur": 0.45},
    }

    manifest = {
        "id": "fire_tier3",
        "name": "Flame Dao Cultivator",
        "element": "fire",
        "tier": 3,
        "version": 3,
        "classificationNotes": classification_notes,
        "classificationDoc": "assets/fire_tier3/raw/CLASSIFICATION.md",
        "frameLayoutNotes": [
            "Canonical frame folders: frames/normal_attack, frames/skill_1, frames/skill_2, frames/skill_3",
            "Legacy frames/combat + frames/burst were identical copies of one Flow sheet — removed; do not recreate",
            "Burst input/state is NOT a separate sprite folder: anim 'burst' plays skill_3 frames; burst_idle reuses normal_attack; aura is in-engine",
            "Per-cell auto horizontal flip when content leans left, so combat frames face RIGHT",
            "See assets/fire_tier3/raw/CLASSIFICATION.md for sheet→set mapping",
        ],
        "inputMap": {
            "LightAttack": {"moveSet": "normal_attack", "anim": "light"},
            "HeavyAttack": {"moveSet": "skill_1", "anim": "heavy"},
            "Skill": {"moveSet": "skill_2", "anim": "skill"},
            "Burst": {
                "moveSet": "skill_3",
                "anim": "burst",
                "note": "Keeps burst buff state; plays skill_3 animation + SFX (no separate burst/ frames)",
            },
        },
        "raw": {
            "lineupSheet": "assets/fire_tier3/raw/cultivator_sheet_alt.webp",
            "moveSetSheets": {k: v.get("sheetPath") for k, v in move_sets.items()},
        },
        "moveSets": move_sets,
        "combat": {
            "frameSize": primary_size,
            "grid": {"cols": 3, "rows": 3},
            "placement": {
                "mode": "translate_only",
                "scale": 1.0,
                "note": "native pixel scale; shared foot ground line + horizontal center",
            },
            "frames": all_frames,
            "animations": anims,
        },
        "ui": ui,
        "audio": {
            "enabledDefault": True,
            "mode": "wav_files",
            "slots": audio_slots,
            "fileSlots": {
                "note": "WAVs from STFT strip per move set (tools/stft_image_to_wav.py)",
                "paths": file_slots,
            },
        },
        "stats": {
            "hp": 100,
            "mp": 80,
            "moveSpeed": 160,
            "dashSpeed": 420,
            "dashDuration": 0.16,
            "burst": {
                "duration": 6.0,
                "damageMul": 1.45,
                "speedMul": 1.25,
                "mpCost": 35,
            },
        },
    }
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Wrote", MANIFEST)

    # STFT → WAV for each non-fallback sheet (and once per unique source)
    try:
        from stft_image_to_wav import run_move_set

        print("== stft -> wav ==")
        seen_sources: set[str] = set()
        for name, ms in move_sets.items():
            sheet = ROOT / ms["sheetPath"]
            key = str(sheet.resolve())
            if key in seen_sources and ms.get("fallback"):
                # Reuse wav paths from source set
                src = FALLBACK_SET.get(name, "skill_1")
                for phase in ("swing", "impact", "burst"):
                    src_path = f"assets/fire_tier3/audio/{src}_{phase}.wav"
                    file_slots[f"{name}_{phase}"] = src_path
                print(f"  {name}: reused audio from {src}")
                continue
            seen_sources.add(key)
            meta = run_move_set(set_name=name, sheet=sheet, write_manifest=False)
            file_slots.update(meta.get("slots") or {})
        # Alias burst_on to skill_3 burst
        if "skill_3_burst" in file_slots:
            file_slots["burst_on"] = file_slots["skill_3_burst"]
        elif "skill_1_burst" in file_slots:
            file_slots["burst_on"] = file_slots["skill_1_burst"]
        manifest["audio"]["fileSlots"]["paths"] = file_slots
        # Ensure synth fallbacks exist for each slot id
        for sid in list(file_slots.keys()) + ["dash", "block", "hit", "burst_on"]:
            kind = "whoosh" if "swing" in sid or sid == "dash" else (
                "burst" if "burst" in sid else "impact"
            )
            audio_slots.setdefault(sid, {"kind": kind, "freq": 180, "dur": 0.12})
        MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print("Updated audio fileSlots")
    except Exception as exc:  # noqa: BLE001
        print("WARN: stft_image_to_wav skipped:", exc)


if __name__ == "__main__":
    main()
