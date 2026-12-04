# MASTER PLAN — IDLE RPG TU TIÊN 2.5D (Chibi Auto-Battle)

> Trạng thái: **GIAI ĐOẠN 1 — chờ duyệt**. Giai đoạn 2 & 3 chỉ chạy sau lệnh `DUYỆT GIAI ĐOẠN 1`.

---

## 1. CẤU TRÚC THƯ MỤC DỰ ÁN

```
D:\VibeGame\2DAutoBattle\
├── assets/
│   ├── raw/              # Ảnh gốc xuất từ ImageFX/Leonardo (JPG/PNG, nền #FFFFFF hoặc #000000)
│   ├── cleaned/          # PNG đã tách nền, alpha sạch, đã de-fringe
│   ├── sliced/           # PNG bộ phận rời (head/torso/arm/leg...) + parts_meta.json
│   ├── characters/       # Nhân vật hoàn thiện theo hệ & cảnh giới (sẵn sàng rig)
│   ├── summons/          # Thần thú triệu hồi
│   ├── minions/          # Quái lính phụ theo wave
│   ├── vfx/              # Hiệu ứng kỹ năng (nền đen, dùng blend Additive/Screen)
│   └── rigged_exports/   # Xuất từ DragonBones/Spine: *_ske.json, *_tex.json, *_tex.png
├── configs/              # Cấu hình chỉ số, khắc chế Ngũ Hành, slice regions, battle rules
├── tools/                # Script Python pipeline xử lý ảnh
└── docs/                 # Tài liệu kế hoạch, quy ước, prompt pack, checklist QA
```

### 1.1 Quy ước đặt tên file (`snake_case`, toàn bộ chữ thường, không dấu)

**Công thức chung**

```
<loai>_<he>_<dinh_danh>_<cap>_<bien_the>.<ext>
```

| Trường | Giá trị hợp lệ |
|---|---|
| `loai` | `char` · `summon` · `minion` · `vfx` · `part` |
| `he` | `kim` · `moc` · `thuy` · `hoa` · `tho` |
| `cap` (cảnh giới) | `t1_luyenkhi` · `t2_kimdan` · `t3_hoathan` |
| `bien_the` | `raw` · `clean` · tên bộ phận · tên animation |

**Mã bộ phận — bắt buộc đúng 6 file cho mỗi nhân vật**

| File | Ý nghĩa | Pivot khớp xoay |
|---|---|---|
| `head.png` | Đầu + tóc + mũ/kim quan | Đáy cổ |
| `torso.png` | Thân + hông + áo | Tâm hông |
| `arm_left.png` | Tay sau (xa camera) | Tâm vai trái |
| `arm_right_weapon.png` | Tay trước + vũ khí | Tâm vai phải |
| `leg_left.png` | Chân sau | Tâm hông trái |
| `leg_right.png` | Chân trước | Tâm hông phải |

**Mã animation:** `idle` · `attack` · `skill` · `hurt` (bổ sung `die`, `run` ở Giai đoạn 3).

**Ví dụ thực tế**

```
assets/raw/char_hoa_kiemtu_t1_luyenkhi_raw.jpg
assets/cleaned/char_hoa_kiemtu_t1_luyenkhi_clean.png
assets/sliced/char_hoa_kiemtu_t1_luyenkhi/arm_right_weapon.png
assets/summons/summon_tho_thiemthu_clean.png
assets/vfx/vfx_hoa_dragon_beam_clean.png
assets/rigged_exports/char_hoa_kiemtu_ske.json
```

---

## 2. HỆ THỐNG NGŨ HÀNH — 5 HỆ PHÁI

Vòng khắc chế: **Kim → Mộc → Thổ → Thủy → Hỏa → Kim** (A → B nghĩa là A khắc B).

| Hệ | Vai trò | Màu chủ đạo | Lối chơi | Vũ khí / Pháp bảo |
|---|---|---|---|---|
| **Kim** | **Kiếm Tu** — sát thương đơn mục tiêu | Trắng bạc `#E8E8F0` + vàng kim `#FFD95A` | Lao vào chém đơn mục tiêu, bạo kích cao, xuyên giáp | Phi kiếm, kiếm quang |
| **Mộc** | **Đan Sư** — hồi phục / tăng ích | Xanh lục ngọc `#4FBF6A` + `#C8F0A0` | Đứng sau, hồi HP theo thời gian, giải độc, buff công | Hồ lô đan dược, cành linh mộc |
| **Thủy** | **Phù Chú Sư** — khống chế / giảm ích | Xanh lam băng `#4FA8E0` + `#BFE8FF` | Khống chế diện rộng (làm chậm, đóng băng), giảm phòng | Phù lục, bút chu sa, băng kính |
| **Hỏa** | **Hỏa Tu** — sát thương diện rộng | Đỏ cam `#E8452A` + `#FFB03A` | Nổ AoE, thiêu đốt theo thời gian, sát thương cao, máu giấy | Hỏa luân, liệt diễm phiến |
| **Thổ** | **Thể Tu** — đỡ đòn / khiên | Nâu đất `#A87B4A` + `#E0C070` | Tuyến đầu, khiêu khích, phản sát thương, tạo khiên | Thiết quyền, thạch giáp, kim chung tráo |

### 2.1 Ba cấp tiến hóa cảnh giới (áp dụng cho cả 5 hệ)

| Cấp | Tên cảnh giới | Hệ số chỉ số | Mô tả trang phục, pháp bảo & khí chất |
|---|---|---|---|
| **T1** | `Luyện Khí` | ×1.0 | Áo vải thô bạc màu, dây lưng thắt nút, dép cỏ. Vũ khí thường không hào quang. Biểu cảm non nớt, nhiệt huyết. |
| **T2** | `Kim Đan` | ×2.6 | Đạo bào thêu hoa văn hệ, giáp vai nhẹ, đai ngọc, giày da. Vũ khí khắc văn + hào quang mỏng quanh thân. Khí chất tự tin, ánh mắt sắc. |
| **T3** | `Hóa Thần` | ×7.2 | Pháp bào bay phấp phới + dải lụa dài, kim quan/mão, bội ngọc, pháp bảo lơ lửng quanh người (phi kiếm, hồ lô, phù lục bay). Hào quang hệ rực rỡ, mắt phát sáng. Khí chất siêu thoát. |

> **Ràng buộc tối ưu bộ nhớ:** cả 3 cấp **dùng chung 1 skeleton**, chỉ hoán đổi texture slot ở Giai đoạn 2. Vì vậy **bind pose của T1/T2/T3 phải giống hệt nhau** — đây là điều kiện bắt buộc khi viết prompt tạo ảnh (xem `docs/PROMPT_PACK.md`).

---

## 3. THẦN THÚ TRIỆU HỒI (5 — mỗi hệ một con)

Kích thước quy chiếu: nhân vật chibi cao **1.0 đơn vị** (≈ 180 px ở scale chiến trường).

| Hệ | Thần thú | Kích thước so với nhân vật | Vai trò chiêu thức |
|---|---|---|---|
| **Kim** | **Bạch Hổ Kim Giáp** (白虎) | cao 3.2× — dài 4.5× | Lao ngang xuyên đội hình địch, sát thương đơn mục tiêu cực lớn + xé giáp 8s |
| **Mộc** | **Thanh Long Mộc Linh** (青龍) | cao 3.8× — dài 6.0× | Bay vòng cung rải mưa linh khí: hồi HP toàn đội + hồi phục theo thời gian 10s |
| **Thủy** | **Huyền Vũ Băng Quy** (玄武) | cao 2.8× | Dập mai xuống đất tạo sóng băng: đóng băng toàn bộ địch 2.5s + giảm tốc |
| **Hỏa** | **Chu Tước Liệt Diễm** (朱雀) | cao 3.5× — sải cánh 5.5× | Bổ nhào phun biển lửa: AoE toàn sân + thiêu đốt 6s |
| **Thổ** | **Thiềm Thừ Kim Tiền** (金蟾) | cao 2.4× | Phun sóng kim tệ: phủ khiên hấp thụ cho toàn đội + khiêu khích |

**Hành vi chung:** triệu hồi tại frame 18 của animation `skill` → vòng pháp trận sáng lên dưới đất → thần thú phóng to vào sân → thi triển đòn → tan biến. Tổng ~2.5 giây. Thần thú **không có thanh máu**, không thể bị nhắm mục tiêu.

---

## 4. QUÁI LÍNH PHỤ — MINIONS (3 loại)

| Mã | Tên | Kích thước | Xuất hiện | Hành vi |
|---|---|---|---|---|
| `minion_tieuyeu` | **Tiểu Yêu** | 0.75× | Mọi wave, số lượng lớn | Máu thấp, lao vào cận chiến, chết nhanh — tạo cảm giác náo nhiệt |
| `minion_khoiloi` | **Khôi Lỗi** (bù nhìn gỗ–đá) | 1.1× | Wave chẵn | Chậm, máu dày, đỡ đòn che cho tuyến sau |
| `minion_linhthu` | **Linh Thú cấp thấp** | 0.9× | Wave ≥ 3 | Tầm xa, bắn đạn linh khí mang hệ của wave |

Mỗi minion có **3 biến thể màu theo hệ** bằng cách tint lúc chạy (không vẽ lại), để tái sử dụng cho wave thuộc các hệ khác nhau.

---

## 5. BỘ VFX (5 hệ × 3 loại = 15 hiệu ứng)

Toàn bộ vẽ trên nền **`#000000`**, nhập game với blend mode **Additive**.

| Loại | Mã | Mô tả | Khung hình |
|---|---|---|---|
| Đòn thường | `vfx_<he>_hit` | Vệt chém / tia bắn nhỏ nổ tại điểm chạm | 8 frames |
| Kỹ năng chủ động | `vfx_<he>_skill` | Chùm năng lượng lớn bay ngang màn hình | 16 frames |
| Triệu hồi / va chạm | `vfx_<he>_summon` | Pháp trận xoay dưới đất + cột sáng bùng lên | 20 frames |

| Hệ | Hình tướng VFX |
|---|---|
| Kim | Kiếm quang trắng bạc, mảnh và sắc, tia lóe hình chữ thập |
| Mộc | Lá xanh xoáy + dây leo phát sáng + hạt phấn ngọc |
| Thủy | Sóng băng xanh lam + mảnh pha lê + bọt nước |
| Hỏa | Lửa rồng đỏ cam + tàn lửa bay lên + sóng xung kích |
| Thổ | Đá nứt vàng nâu + bụi đất + đồng tiền vàng bay |

---

## 6. TỔNG KHỐI LƯỢNG TÀI NGUYÊN (mục tiêu Giai đoạn 3)

| Hạng mục | Ảnh gốc cần tạo | File PNG sau cắt lớp |
|---|---|---|
| Nhân vật (5 hệ × 3 cấp) | 15 | 15 × 6 = **90** |
| Thần thú | 5 | 5 × 4 (đầu / thân / chi / đuôi) = **20** |
| Minions (3 loại) | 3 | 3 × 6 = **18** |
| VFX | 15 | **15** sprite sheet |
| **Tổng** | **38 ảnh gốc** | **143 file PNG** |

---

## 7. PIPELINE KỸ THUẬT (đã dựng xong ở Giai đoạn 1)

```
[ImageFX / Leonardo.ai]  →  assets/raw/*.jpg
        │   tools/01_remove_bg.py    (flood-fill từ viền + alpha matte + de-fringe)
        ▼
   assets/cleaned/*_clean.png        (RGBA sạch, không halo trắng/đen)
        │   tools/02_slice_parts.py  (cắt theo configs/slice_regions.json + joint extension)
        ▼
   assets/sliced/<ten>/{head, torso, arm_left, arm_right_weapon, leg_left, leg_right}.png
                                     + parts_meta.json (pivot từng khớp)
        ▼
 [GIAI ĐOẠN 2] DragonBones Pro / Spine → assets/rigged_exports/*_ske.json
        ▼
 [GIAI ĐOẠN 3] Battlefield Assembly + Y-Sorting + vòng lặp Auto-battle
```

### 7.1 Vì sao không dùng `rembg` làm mặc định

`rembg` (U^2-Net) được huấn luyện cho ảnh chụp thật. Với line-art nền phẳng nó **bào mỏng nét viền đen** và làm nhòe đuôi lụa, chóp tóc, răng nanh. Nền ở đây đã là `#FFFFFF` / `#000000` tuyệt đối, nên **flood-fill từ viền ảnh + alpha matte** cho kết quả sạch hơn, nhanh hơn, không phải tải model ~180 MB.

Quan trọng hơn: flood-fill chỉ xoá vùng nền **nối liền với mép ảnh**, nên giữ nguyên các mảng **trắng nằm bên trong nhân vật** (lông Bạch Hổ, áo trắng, răng) — điều mà cách lọc theo ngưỡng màu toàn cục sẽ xoá nhầm.

`tools/01_remove_bg.py` vẫn giữ cờ `--engine rembg` để dự phòng khi gặp ảnh nền không phẳng.

---

## 8. CHECKLIST QA CHO MỖI ASSET

- [ ] Nền trong suốt hoàn toàn; zoom 400% không thấy viền trắng/đen (halo)
- [ ] Viền đen ngoài cùng còn nguyên độ dày, không bị bào mỏng
- [ ] 6 bộ phận tách rời, mỗi bộ phận có phần nối dài vào khớp (joint extension ≥ 12 px)
- [ ] Pivot ghi trong `parts_meta.json` nằm đúng tâm khớp xoay
- [ ] Ghép lại 6 bộ phận theo pivot trùng khớp với ảnh gốc (`02_slice_parts.py --verify`)
- [ ] Tên file đúng quy ước `snake_case`
