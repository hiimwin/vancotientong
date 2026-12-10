# fire_tier3 multi-sheet classification (2026-12-10)

Acquired from Google Flow (VibeNano 3 collection) via Chrome CDP `asb` fetch + Chrome Cache high-res PNGs.

## Classification (screenshot left-to-right)

| Set | Visual | Source | Saved |
|-----|--------|--------|-------|
| normal_attack | slash/swing circular fire arcs | cache/CDP (md5 `34c6ba16` / cdp_tile_01) | `raw/normal_attack_sheet.png` |
| skill_1 | thrust/lunge forward cones | cache/CDP (md5 `58532159` / cdp_tile_02) | `raw/skill_1_sheet.png` |
| skill_2 | elongated projectile/thrust blast | cache/CDP (md5 `8c3bfbf8` / cdp_tile_00) | `raw/skill_2_sheet.png` |
| skill_3 | dragon-head cast/summon | Chrome Cache PNG (md5 `3cea2cb7`) | `raw/skill_3_sheet.png` |

All four `moveSets.*.fallback = false`.

## Outputs

- Frames: `frames/<set>/f0.png` … `f8.png` (translate-only, auto face-right)
- Audio: `audio/<set>_{swing,impact,burst,full_action}.wav` (STFT bottom 25%)
- Docs: this file + `manifest.json` v3

## Inputs

- **J** = normal_attack (light)
- **K** = skill_1 (heavy)
- **U** = skill_2 (skill)
- **I** = skill_3 / burst state (no separate `frames/burst` folder)
