# 2DBattle — Real-Time Action Tu Tiên (Mode A)

## Goal
New project in `D:\VibeGame\2DBattle` (not `2DAutoBattle`). Real-time movement + combat on an open map; shared core for PK and farm.

## Asset pipeline (`fire_tier3`)
- Raw sheets from Flow MCP download (`normal_attack`, `skill_1`…`skill_3`).
- Move-set frames: top 75% of each sheet → 3×3, alpha clean, shared foot anchor; local indices 0/7/8 are H-flipped so all faces RIGHT.
- Canonical folders: `frames/normal_attack`, `frames/skill_*`. Legacy identical `combat/` + `burst/` copies removed — Burst state uses `skill_3` anim + in-engine aura.
- Lineup: tier1/2/3 portraits + icons for HUD.
- Audio: STFT strip → WAV slots + WebAudio synth placeholders (no hard fail).

## Runtime architecture
- `UnifiedInputManager` — keyboard + Gamepad API, local 2P, remap → localStorage.
- `CombatEntity` — state machine, hit/hurt boxes, hitstop, knockback, burst.
- `WorldMapScene` — map, camera follow, props, landmarks, farm targets.
- Modes: P1 vs Bot / Dummy / Local 2P.

## Controls (default)
- P1: WASD, J/K/U/L/Shift/I
- P2: Arrows + Numpad (or hot-plugged gamepad)
