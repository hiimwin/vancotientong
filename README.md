# 2DBattle — Real-Time Action Tu Tiên

Bản mới (không dùng `2DAutoBattle`). Chiến đấu real-time **trực tiếp trên map** (chế độ A), dùng chung lõi cho PK đối kháng và farm/khám phá.

## Chạy nhanh

Trong thư mục dự án:

```powershell
cd D:\VibeGame\2DBattle
python -m http.server 5173
```

Mở trình duyệt: [http://localhost:5173/](http://localhost:5173/)

> Cần local server vì game load asset bằng ES modules (`fetch` / `import`).

## Test 2 người

1. Chọn **Local 2P**.
2. **P1**: `WASD` + `J/K/L/U/I` + `Shift` (lướt).
3. **P2**: mũi tên + Numpad, hoặc cắm tay cầm (tự ưu tiên gán P2).
4. Đổi thiết bị / remap trong panel bên dưới (lưu `localStorage`).

## Asset `fire_tier3`

```
assets/fire_tier3/
  raw/                      # sheet gốc từ Google Flow (normal_attack / skill_1..3)
  frames/normal_attack/     # Light + Idle/Move base set (9 frames, top 75%, 3×3)
  frames/skill_1/           # Heavy
  frames/skill_2/           # Skill (fallback→skill_1 until dedicated sheet exists)
  frames/skill_3/           # Burst anim frames (fallback→skill_1 until dedicated sheet)
  ui/                       # portrait + icon tier1/2/3
  audio/                    # WAV slots từ STFT strip
  manifest.json
```

**Naming note:** Old `frames/combat` and `frames/burst` were identical copies of the same Flow sheet
(burst aura was always meant to be in-engine). They are removed. Runtime Burst state plays
`skill_3` animation (+ in-engine aura); Idle/Move/Light use `normal_attack`.

Tách lại frame:

```powershell
python tools\process_fire_tier3.py
```

## Debug

Trong game bật **Hitbox / Hurtbox / Foot Anchor / FPS**.
