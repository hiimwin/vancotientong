# PROMPT PACK — Chuẩn tạo ảnh cho ImageFX / Leonardo.ai

Dùng cho: `labs.google/fx/tools/image-fx` hoặc Leonardo.ai (model **Leonardo Lightning XL** / **Anime XL**, Alchemy **OFF**, PhotoReal **OFF**, Contrast **High**).

---

## 0. KHỐI STYLE DÙNG CHUNG (dán vào MỌI prompt nhân vật / thần thú / quái)

```
STYLE_BLOCK =
2D game character sprite, SD chibi proportion 1:2 (head exactly half of total body height),
short chubby limbs, sharp readable facial expression, bold uniform black outlines of even
thickness, simple 2-tone cel shading with hard-edged shadow, flat color fills, no gradient,
no soft airbrush, no blur, no 3D render, no ambient occlusion, no drop shadow, no ground shadow,
three-quarter front view facing right, full body visible, standing on an invisible floor,
arms legs and weapon clearly separated from torso with visible gaps, no overlapping limbs,
no foreshortening, centered composition with even margin on all sides,
pure solid white background #FFFFFF, isolated on white, sticker style, high resolution
```

## 0.1 NEGATIVE PROMPT DÙNG CHUNG (bắt buộc — Leonardo có ô riêng; ImageFX thì nối vào cuối sau chữ `avoid:`)

```
NEGATIVE_BLOCK =
photorealistic, 3d render, octane, unreal engine, realistic shading, soft gradient, airbrush,
blurry, depth of field, bokeh, glow background, colored background, gray background, gradient
background, textured background, paper texture, canvas, noise, grain, watermark, signature,
text, logo, letters, ui, frame, border, panel, speech bubble,
drop shadow, cast shadow on floor, reflection, vignette,
multiple characters, duplicate, twins, crowd, collage, multiple views, turnaround sheet,
character sheet, multiple poses, side by side,
cropped, cut off limbs, out of frame, close-up, portrait only, bust shot,
overlapping arms, arms crossed, hands behind back, hands in pockets, limbs merged into body,
weapon overlapping torso, hidden hands, hidden feet,
extra limbs, extra fingers, deformed hands, mutated, disfigured, asymmetrical eyes,
realistic human proportion, tall body, adult proportion, long legs,
anime screenshot, manga panel, lineless art, thin inconsistent outlines, sketch, rough lines,
copyrighted character, naruto, pokemon, genshin, brand logo, clan symbol, trademark emblem
```

> **Lưu ý bản quyền:** không mô tả bất kỳ huy hiệu, ký hiệu tộc, hay tạo hình nhận diện của tác phẩm có sẵn. Hoa văn chỉ dùng mô-típ dân gian chung: mây cuộn (cloud scroll), sóng nước, hồi văn (meander), vảy rồng, hoa sen.

---

## 1. NHÂN VẬT MẪU — KIẾM TU HỆ HỎA

> Lưu ý nhất quán: bind pose của T1 và T3 **phải giống hệt nhau** (cùng góc tay, cùng độ dang chân) để dùng chung 1 skeleton. Câu mô tả tư thế dưới đây được giữ nguyên từng chữ ở cả hai cấp.

### POSE_BLOCK (giữ nguyên tuyệt đối cho cả T1, T2, T3)

```
POSE_BLOCK =
neutral A-pose battle idle, both arms lowered and spread away from the body at about 35 degrees,
left arm (far side) empty and slightly behind, right arm (near side) extended forward-down
holding a straight sword angled down-right away from the torso, legs apart in a shoulder-width
stance with both feet fully visible and separated, head turned slightly right, chin level
```

### 1.1 — `char_hoa_kiemtu_t1_luyenkhi_raw`

```
Chibi fire-element sword cultivator boy, Luyen Khi realm (lowest rank),
coarse undyed linen robe with frayed hem, dull crimson sash tied in a simple knot,
cloth wrist wraps, straw sandals, plain unadorned iron short sword with no glow,
messy black topknot hair, determined eager young face, no armor, no jewelry, no aura,
muted dusty red and gray color palette,
POSE_BLOCK, STYLE_BLOCK
avoid: NEGATIVE_BLOCK
```

### 1.2 — `char_hoa_kiemtu_t2_kimdan_raw`

```
Chibi fire-element sword cultivator youth, Kim Dan realm (middle rank),
crimson and orange embroidered daoist robe with flame cloud-scroll pattern,
light gilded shoulder guard on the right shoulder only, jade belt with amber pendant,
black leather boots, engraved sword with a thin orange glow along the blade,
neat black topknot with a bronze hairpin, confident sharp eyes, faint ember aura outline,
vivid red orange and gold color palette,
POSE_BLOCK, STYLE_BLOCK
avoid: NEGATIVE_BLOCK
```

### 1.3 — `char_hoa_kiemtu_t3_hoathan_raw`

```
Chibi fire-element sword immortal, Hoa Than realm (highest rank),
flowing layered crimson and gold dharma robe with long trailing silk ribbons streaming behind,
golden phoenix-feather crown, ornate flame-pattern pauldrons, jade waist ornaments,
two small flying swords hovering in the air beside him, blazing orange sword wreathed in fire,
long black hair flowing upward, glowing bright orange eyes, radiant transcendent expression,
brilliant red orange gold and white color palette,
POSE_BLOCK, STYLE_BLOCK
avoid: NEGATIVE_BLOCK
```

---

## 2. THẦN THÚ MẪU — THIỀM THỪ KIM TIỀN (hệ Thổ)

**Liên kết trong kế hoạch:** Thiềm Thừ là thần thú của **hệ Thổ — Thể Tu**, vai trò phủ khiên hấp thụ cho toàn đội + khiêu khích. Chọn Thổ vì cóc vàng trong văn hóa Á Đông gắn với tài lộc và sự vững chãi (ngồi lỳ, không di chuyển) — khớp với hành Thổ hơn hành Kim.

```
Giant chibi golden toad beast spirit, earth element guardian summon,
massive squat body with deep red-brown back and bright golden yellow belly,
bronze lamellar armor plates on shoulders and flanks with red tassel cords,
a huge glowing gold coin with a square hole held in its wide mouth,
thick heavy legs planted wide apart on the ground, grumpy proud half-lidded eyes,
heavy imposing bulk, side three-quarter view facing right, full body visible,
bold uniform black outlines of even thickness, simple 2-tone cel shading, flat color fills,
no gradient, no blur, no 3d render, no drop shadow,
pure solid white background #FFFFFF, isolated on white, high resolution
avoid: NEGATIVE_BLOCK
```

## 2.1 THẦN THÚ — BẠCH HỔ KIM GIÁP (hệ Kim)

```
Giant chibi white tiger beast spirit, metal element guardian summon,
pure white fur with pale gold and jade-green glowing stripes, cyan glowing eyes,
ornate gold and silver forehead crown armor with swirling cloud-scroll engraving,
long flowing pale gold silk ribbons trailing from the armor behind the body,
powerful lunging pounce stance, roaring with mouth wide open showing fangs,
side three-quarter view facing right, full body and tail visible,
bold uniform black outlines of even thickness, simple 2-tone cel shading, flat color fills,
no gradient, no blur, no 3d render, no drop shadow,
pure solid white background #FFFFFF, isolated on white, high resolution
avoid: NEGATIVE_BLOCK
```

---

## 3. VFX MẪU — LUỒNG LỬA RỒNG BAY NGANG (nền đen)

> **Khác biệt bắt buộc:** VFX dùng nền **`#000000`**, và **KHÔNG có viền đen** (viền đen sẽ thành lỗ thủng khi blend Additive).

### VFX_STYLE_BLOCK

```
VFX_STYLE_BLOCK =
2D game skill effect sprite, anime VFX, bright saturated emissive colors, hot white-hot core
fading to saturated mid tone then to deep tone at the edges, crisp hard-edged flame shapes,
cel-shaded flame tongues, sharp energy shards, no black outline, no character, no background
scenery, effect only, floating in empty void,
pure solid black background #000000, isolated on black, designed for additive blending,
horizontal composition, high resolution
```

### 3.1 — `vfx_hoa_dragon_beam_raw`

```
A horizontal torrent of fire shaped like a roaring dragon made of flame, flying left to right
across the frame, elongated serpentine fire body with a fierce flaming dragon head at the right
end, trailing fire tail and flying embers at the left end, white-hot core, orange body,
deep red outer flames, shockwave ring at the head,
VFX_STYLE_BLOCK
avoid: NEGATIVE_BLOCK, white background, gray background, character, person, dragon scales
texture detail, realistic fire photo, smoke, dark muddy colors
```

### 3.2 — Mẫu cho 4 hệ còn lại (thay cụm mô tả, giữ nguyên `VFX_STYLE_BLOCK`)

| Hệ | Cụm mô tả thay thế |
|---|---|
| Kim | `a horizontal slash of razor-sharp silver-white sword light streaking left to right, thin crescent blade arcs, cross-shaped lens flare at the impact point, white-hot core, pale gold edges` |
| Mộc | `a horizontal surge of swirling green leaves and glowing vines streaking left to right, jade light particles, blooming lotus burst at the head, white-green core, emerald edges` |
| Thủy | `a horizontal torrent of ice water shaped like a serpent streaking left to right, sharp crystal ice shards, frozen mist, white-cyan core, deep blue edges` |
| Thổ | `a horizontal wave of cracking golden earth and stone streaking left to right, flying gold coins and rock shards, dust burst at the head, white-gold core, brown edges` |

---

## 4. QUY TẮC ĐẶT TÊN SAU KHI TẠO XONG

Tải ảnh về, đổi tên **đúng mã dưới đây**, rồi bỏ vào `D:\VibeGame\2DAutoBattle\assets\raw\` :

| Prompt | Tên file bắt buộc |
|---|---|
| 1.1 | `char_hoa_kiemtu_t1_luyenkhi_raw.jpg` |
| 1.2 | `char_hoa_kiemtu_t2_kimdan_raw.jpg` |
| 1.3 | `char_hoa_kiemtu_t3_hoathan_raw.jpg` |
| 2 | `summon_tho_thiemthu_raw.jpg` |
| 2.1 | `summon_kim_bachho_raw.jpg` |
| 3.1 | `vfx_hoa_dragon_beam_raw.jpg` |

Sau đó chạy:

```powershell
python tools\01_remove_bg.py --all
```

---

## 5. TIÊU CHÍ LOẠI BỎ ẢNH (reject) TRƯỚC KHI ĐƯA VÀO PIPELINE

Loại ngay và tạo lại nếu ảnh dính một trong các lỗi:

1. Nền không phải trắng tinh (có bóng đổ xám dưới chân, có vignette, có vệt màu).
2. Tay/vũ khí chồng lên thân → không thể tách layer.
3. Bàn tay hoặc bàn chân bị khuất sau thân.
4. Viền đen dày mỏng không đều hoặc bị đứt nét.
5. Có chữ, watermark, khung viền, hoặc nhiều nhân vật trong một ảnh.
6. Có bóng đổ dưới chân (`cast shadow`) — sẽ bị tách nền ăn mất hoặc để lại vệt xám.
