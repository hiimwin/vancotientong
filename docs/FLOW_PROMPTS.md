# GOOGLE FLOW — BỘ LỆNH TẠO ẢNH (còn 29 lượt)

**Thiết lập mỗi lượt:** Tab **Hình ảnh** · **16:9** · **Nano Banana 2.1** · tải **1K — Kích thước gốc**.
Panel xác nhận **"Quá trình tạo sẽ tốn 0 tín dụng"**.

**Style reference:** ảnh bạn tải lên *không có* trong thư viện Flow của browser này (mục "Tập tải lên" trống). Cách đang dùng: bấm **+** → chọn **mục đầu danh sách** (sheet mới nhất đã duyệt) → **Thêm vào câu lệnh**. Nhờ vậy nét vẽ nối tiếp theo chuỗi Kim → Mộc → Thủy → Hỏa → Thổ.

---

## A. KHỐI DÙNG CHUNG CHO NHÂN VẬT

Mỗi lệnh nhân vật = `REF_GUARD` + `SHEET_HEAD` + 3 dòng mô tả cấp + `SHEET_TAIL`.

**REF_GUARD** (chống AI chép lại nhân vật mẫu):
```
Use the attached image ONLY as an art style reference for line weight, cel shading and body proportions. Do NOT copy its characters, costumes, colors or weapons. Create completely new different characters as described below.
```

**SHEET_HEAD**:
```
2D mobile game character evolution sheet, 3 characters standing side-by-side in a horizontal row with VERY wide empty space between them, no effects touching between characters. SD chibi style, bold uniform black outlines, simple 2-tone cel shading, vibrant colors.
```

**SHEET_TAIL**:
```
All three facing three-quarter right, full body from head to toe, clearly separated from each other, isolated on a pure solid white background #FFFFFF, no ground shadow, no text.
```

> **Quan trọng — "VERY wide empty space" và "no effects touching"**: sheet Hỏa đầu tiên bị hào quang lửa của cấp 2 và cấp 3 dính liền nhau, phải cắt cưỡng bức bằng `--force`. Hai câu này làm giảm hẳn rủi ro đó.

---

## B. 15 LỆNH NHÂN VẬT CÒN LẠI

Mỗi ô dưới đây là 3 dòng chèn vào giữa `SHEET_HEAD` và `SHEET_TAIL`.

### Hệ Kim

**`kim_02` Bạch Y Kiếm Cơ** → `sheet_char_kim_02`
```
Left: young female sword apprentice with silver-white hair in a high ponytail, plain white cloth training robe, holding two short plain steel swords. Center: upgraded female sword knight in polished white and silver plate armor with a flowing white cape, holding two glowing silver twin swords. Right: awakened supreme silver sword goddess in radiant white-gold winged armor with a silver halo behind her and three floating twin blades orbiting her.
```

**`kim_03` Kim Cang Đao Khách** → `sheet_char_kim_03`
```
Left: young stocky male blade apprentice with spiky golden-blond hair, coarse brown vest, carrying a plain heavy iron broadsword. Center: upgraded muscular male blade warrior in bronze and gold lamellar armor, carrying a huge engraved golden broadsword. Right: awakened supreme golden blade titan in massive radiant gold armor with a sunburst halo and three floating broadswords.
```

**`kim_04` Tử Điện Thích Khách** → `sheet_char_kim_04`
```
Left: young female assassin apprentice with a dark cloth mask covering the lower half of her face, simple grey hooded tunic, holding a plain short dagger. Center: upgraded female assassin in sleek platinum-white scarf and dark leather armor, holding a glowing violet short sword and throwing darts. Right: awakened supreme lightning assassin in violet-white armor with crackling purple halo and three floating lightning daggers.
```

### Hệ Mộc

**`moc_02` Thanh Trúc Đạo Nhân** → `sheet_char_moc_02`
```
Left: young male taoist apprentice with a small topknot, plain hemp green robe, holding a simple bamboo staff. Center: upgraded middle-aged taoist with a long beard and high topknot, embroidered green taoist robe, holding a white horsetail whisk. Right: awakened supreme bamboo immortal, long white beard, flowing jade-green and gold robe, bamboo leaf halo behind him and three floating jade talisman tablets.
```

**`moc_03` Linh Điệp Tiểu Muội** → `sheet_char_moc_03`
```
Left: cute little girl apprentice with twin side buns, simple light green short robe, holding a plain bamboo flute. Center: upgraded cheerful young girl in jade green layered dress with butterfly hair ornaments, playing a glowing green bamboo flute with small butterflies around. Right: awakened supreme butterfly fairy in luminous emerald and gold dress with a blooming flower halo and three floating glowing butterflies.
```

**`moc_04` Vạn Độc Tôn Giả** → `sheet_char_moc_04`
```
Left: young male herbalist apprentice in a dull dark-green hooded tunic, carrying a small clay poison jar. Center: upgraded mysterious male poison cultivator in deep dark-green hooded robe, holding a glowing toxic-green bottle with vapor. Right: awakened supreme poison patriarch in dark emerald and black robe with a venom-green halo and three floating glowing poison gourds.
```

### Hệ Thủy

**`thuy_02` Bích Thủy Thánh Nữ** → `sheet_char_thuy_02`
```
Left: young female water apprentice with short blue hair, plain pale blue robe, holding a simple wooden staff. Center: upgraded female water priestess with long flowing blue hair, azure silk dress, holding a glowing crystal jade staff. Right: awakened supreme water goddess with extremely long flowing blue hair, white-azure celestial gown, water ring halo behind her and three floating water orbs.
```

**`thuy_03` Hàn Sương Cầm Sư** → `sheet_char_thuy_03`
```
Left: young male scholar apprentice in a plain pale grey-blue scholar robe, carrying a small plain zither on his arm. Center: upgraded elegant male scholar in deep blue embroidered scholar robe, holding a glowing cyan guqin zither with frost sound waves. Right: awakened supreme frost zither immortal in white-blue silk robe with an ice sound-wave halo and three floating frozen zither strings.
```

**`thuy_04` Thương Hải Lão Tổ** → `sheet_char_thuy_04`
```
Left: young male fisher apprentice, bare-shouldered in rough blue cloth wraps, holding a plain wooden trident. Center: upgraded burly male sea cultivator in dark blue fish-scale armor, holding a glowing coral trident. Right: awakened supreme sea patriarch in deep-ocean scale armor with a whirlpool halo and three floating sea-pearl orbs.
```

### Hệ Hỏa

**`hoa_02` Phượng Vũ Nữ Đế** → `sheet_char_hoa_02`
```
Left: young female fire apprentice with short red hair, plain dull red tunic, holding two small plain iron rings. Center: upgraded female fire general in bright red and gold ornate armor, wielding two burning fire wheels. Right: awakened supreme phoenix empress in radiant crimson-gold feathered armor with a phoenix wing halo and three floating fire rings.
```

**`hoa_03` Liệt Hỏa Cuồng Tăng** → `sheet_char_hoa_03`
```
Left: young bald male monk apprentice in a plain orange-brown kasaya robe, holding a plain wooden staff. Center: upgraded muscular bald warrior monk with a glowing fire prayer-bead necklace, red-gold kasaya, holding a burning monk staff. Right: awakened supreme flame arhat in blazing gold-red robe with a fire wheel halo and three floating burning prayer beads.
```

**`hoa_04` Phần Thiên Tán Nhân** → `sheet_char_hoa_04`
```
Left: young scruffy male wanderer in a loose dull red robe, carrying a plain wine gourd. Center: upgraded wild carefree male cultivator in open crimson robe, holding a flaming wine gourd and a burning folding fan. Right: awakened supreme sky-burning free immortal in blazing red-gold tattered robe with a flame halo and three floating fire gourds.
```

### Hệ Thổ

**`tho_02` Khai Sơn Lực Sĩ** → `sheet_char_tho_02`
```
Left: young burly male apprentice with a plain cloth headband, brown work clothes, carrying a plain stone hammer. Center: upgraded hugely muscular warrior with a carved stone headband, earth-brown plated armor, carrying a giant stone warhammer. Right: awakened supreme mountain-splitting titan in colossal amber-gold rock armor with a cracked-earth halo and three floating stone hammers.
```

**`tho_03` Hậu Thổ Nương Nương** → `sheet_char_tho_03`
```
Left: young female earth apprentice in plain brown hemp robe, holding a small clay seal. Center: upgraded dignified female earth priestess in yellow-brown ornate armored robe, holding a glowing jade mountain seal. Right: awakened supreme earth mother goddess in majestic gold-brown ceremonial armor with a mandala halo and three floating jade seals.
```

**`tho_04` Thiết Giáp Hành Giả** → `sheet_char_tho_04`
```
Left: young male pilgrim in plain grey cloth wraps with bandaged fists. Center: upgraded armored pilgrim fully encased in ancient dark stone plate armor with glowing amber cracks, fighting with bare armored fists. Right: awakened supreme stone golem monk in colossal ancient quartz armor with a stone ring halo and three floating crystal fists.
```

### Lệnh cắt (dùng chung)

```powershell
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_char_kim_02 --expect 3 --canvas 512 --names char_kim_02_t1,char_kim_02_t2,char_kim_02_t3 --extra=--force
```

---

## C. 2 LỆNH DÁNG TUNG CHIÊU (`skill_pose`)

**Lệnh S1** (Kim + Mộc + Thủy) → `sheet_skill_a`
```
REF_GUARD. 2D mobile game character action pose sheet, 3 characters in mid-air leaping attack poses, side-by-side with VERY wide empty space between them. SD chibi style, bold uniform black outlines, simple 2-tone cel shading. Left: male sword immortal in gold-white armor jumping high with sword raised overhead for a downward slash, cape billowing backward, fierce determined face. Center: female alchemist immortal in jade-gold robe floating upward with both hands forming a seal above her head, sleeves flowing back. Right: male talisman sorcerer in azure robe leaping forward thrusting an open palm ahead, talismans trailing behind. No fire, no water, no magic effects drawn on the characters, characters only. All facing three-quarter right, full body, clearly separated, isolated on a pure solid white background #FFFFFF, no ground shadow, no text.
```

**Lệnh S2** (Hỏa + Thổ) → `sheet_skill_b`
```
REF_GUARD. 2D mobile game character action pose sheet, 2 characters in mid-air leaping attack poses, side-by-side with VERY wide empty space between them. SD chibi style, bold uniform black outlines, simple 2-tone cel shading. Left: male fire war god with red hair in crimson-gold armor leaping with a spear thrust forward, cape streaming back, fierce roaring face. Right: muscular male earth guardian in gold-brown rock armor smashing downward with both fists together from a high jump. No fire, no earth, no magic effects drawn on the characters, characters only. Both facing three-quarter right, full body, clearly separated, isolated on a pure solid white background #FFFFFF, no ground shadow, no text.
```

```powershell
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_skill_a --expect 3 --canvas 512 --names char_kim_01_skill,char_moc_01_skill,char_thuy_01_skill --extra=--force
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_skill_b --expect 2 --canvas 512 --names char_hoa_01_skill,char_tho_01_skill --extra=--force
```

---

## D. 3 THẦN THÚ CÒN LẠI (1 ảnh 3 con) → `sheet_summon_b`

```
REF_GUARD. 2D mobile game giant boss monster sprite sheet, 3 giant spirit beasts side-by-side with VERY wide empty space between them. SD chibi monster style, massive bulky bodies, bold thick black outlines, simple 2-tone cel shading, vibrant colors. Left: giant crimson-gold phoenix with blazing wings spread wide, long fire tail feathers. Center: giant black-and-blue armored turtle with a frozen crystal shell and a blue serpent coiled around it. Right: giant grey stone ape with glowing amber cracks across its rocky body, pounding its chest. All facing three-quarter right, full bodies clearly separated, isolated on a pure solid white background #FFFFFF, no ground shadow, no text.
```

```powershell
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_summon_b --expect 3 --canvas 1024 --names summon_chutuoc,summon_huyenvu,summon_cuvien --extra=--force
```

---

## E. QUÁI LÍNH PHỤ (4 con, **hướng mặt sang TRÁI**) → `sheet_minion`

```
2D mobile game chibi monster sprite sheet, 4 small monsters side-by-side with VERY wide empty space between them. SD chibi style, bold uniform black outlines, simple 2-tone cel shading, vibrant colors. First: small green goblin imp with a crude club. Second: wooden straw scarecrow puppet with talisman paper on its head. Third: small grey stone gargoyle beast. Fourth: floating purple ghost wisp with glowing eyes. All facing three-quarter LEFT, full body, clearly separated, isolated on a pure solid white background #FFFFFF, no ground shadow, no text.
```

```powershell
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_minion --expect 4 --canvas 512 --names minion_01,minion_02,minion_03,minion_04 --extra=--force
```

---

## F. 2 LƯỚI VFX — NỀN ĐEN `#000000`

> **KHÔNG viền đen** (viền đen thành lỗ thủng khi blend Additive). **KHÔNG đính kèm style reference** cho hai lệnh này.

**VFX A** (Kim · Mộc · Thủy) → `sheet_vfx_a`
```
2D game skill effect sprite sheet, 3 separate anime VFX energy blasts side-by-side with VERY wide empty space between them. Bright saturated emissive colors, white-hot core fading to saturated mid tone then deep tone at the edges, crisp hard-edged shapes, cel-shaded, no black outline, no characters, no scenery. Left: a horizontal crescent slash of razor-sharp silver-gold sword light with a cross-shaped flare. Center: a swirling burst of green thorned vines and glowing jade leaves. Right: a crashing cyan tidal wave with sharp ice crystal shards. All clearly separated, isolated on a pure solid black background #000000, designed for additive blending, no text.
```

**VFX B** (Hỏa · Thổ) → `sheet_vfx_b`
```
2D game skill effect sprite sheet, 2 separate anime VFX energy blasts side-by-side with VERY wide empty space between them. Bright saturated emissive colors, white-hot core fading to saturated mid tone then deep tone at the edges, crisp hard-edged shapes, cel-shaded, no black outline, no characters, no scenery. Left: a roaring horizontal fire dragon head made of flame with flying embers. Right: an eruption of golden-brown rock pillars with a shockwave dust ring. Both clearly separated, isolated on a pure solid black background #000000, designed for additive blending, no text.
```

```powershell
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_vfx_a --expect 3 --canvas 512 --mode vfx --names vfx_kim_01,vfx_moc_01,vfx_thuy_01 --extra=--force
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_vfx_b --expect 2 --canvas 512 --mode vfx --names vfx_hoa_01,vfx_tho_01 --extra=--force
```

---

## G. 6 BẢN ĐỒ CHIẾN TRƯỜNG

> **BẮT BUỘC: gỡ bỏ style reference nhân vật trước khi chạy nhóm này** — nếu không Flow sẽ vẽ nhân vật đứng giữa bản đồ. Trong ô nhập, bấm **×** trên chip "Thành phần" để gỡ, hoặc bấm **Xoá câu lệnh** rồi gõ lại mà không đính kèm gì.

**BG_TAIL dùng chung:**
```
2D anime cel-shaded game battle background, bold clean outlines, flat 2-tone shading, horizontal 16:9 composition. The LOWER HALF must be a wide flat empty open ground platform for a 5v5 battle formation, completely empty. No characters, no people, no creatures, no UI, no text, no watermark.
```

| # | File | Phần mô tả đứng trước BG_TAIL |
|---|---|---|
| 1 | `bg_01_tienson` | `A stone platform on a cliff top above a sea of sunset clouds, distant floating jade peaks with waterfalls, an ancient Chinese pavilion on the right cliff, warm golden sunset sky.` |
| 2 | `bg_02_rungtruc` | `A stone-paved path through a dense purple and green bamboo forest, soft mystical light beams between the stalks, drifting bamboo leaves.` |
| 3 | `bg_03_hoalong` | `A black stone bridge platform across a sea of glowing orange lava, erupting volcano in the background, dark smoky red sky with floating embers.` |
| 4 | `bg_04_bangcung` | `A polished crystal ice platform in front of a towering blue ice palace, frozen pillars, green and purple aurora in the night sky.` |
| 5 | `bg_05_cophaptran` | `A barren cracked earth battlefield with hundreds of ancient broken swords stabbed into the ground at angles, dark stormy sky with lightning.` |
| 6 | `bg_06_thientrieu` | `A vast jade and gold celestial courtyard floating among nine layers of clouds, a radiant golden heavenly gate in the background, divine golden light.` |

Tải 6 ảnh về `assets/backgrounds/` đúng tên trên (`.png`), rồi chạy:

```powershell
python D:\VibeGame\2DAutoBattle\tools\build_database.py
```

Prototype sẽ tự thay nền vẽ bằng code bằng ảnh thật.

---

## H. TIÊU CHÍ LOẠI ẢNH

1. Nền không trắng tinh (hoặc đen tinh với VFX); có bóng đổ dưới chân.
2. Các nhân vật **dính nhau** hoặc hiệu ứng nối liền nhau → script báo thiếu cụm. Thêm `--extra=--force` để cắt cưỡng bức, hoặc tạo lại.
3. Thiếu nhân vật (ra 2 thay vì 3), có chữ, watermark lớn, khung viền.
4. Bản đồ: có nhân vật đứng giữa (do quên gỡ style reference) → tạo lại.

---

## I. BỘ 4 KHUNG HÀNH ĐỘNG (`idle` · `windup` · `strike` · `hurt`)

> Làm **1 lệnh cho mỗi nhân vật chủ lực** (5 lệnh). Giữ style reference như mục A.
> Thay `<MÔ TẢ NHÂN VẬT>` bằng mô tả tương ứng trong `docs/CHARACTER_ROSTER.md`.

```
Use the attached image ONLY as an art style reference. 2D game character action frame sheet, THE SAME ONE CHARACTER drawn 4 times side-by-side in a horizontal row with VERY wide empty space between each pose, identical costume colors and identical proportions in all 4 drawings. SD chibi style, bold uniform black outlines, simple 2-tone cel shading. The character is <MÔ TẢ NHÂN VẬT>.
Pose 1 (idle): standing battle-ready stance, head slightly tilted, weapon held at hip level.
Pose 2 (windup): leaning back, weapon raised high overhead, gathering energy, knees bent.
Pose 3 (strike): lunging far forward, weapon swung hard across in a big horizontal slash, aggressive shouting face.
Pose 4 (hurt): knocked backward, body arched back, eyes squeezed shut, arms flailing.
All four facing three-quarter right, full body from head to toe, clearly separated, no motion lines, no effects, isolated on a pure solid white background #FFFFFF, no ground shadow, no text.
```

```powershell
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_act_kim_01 --expect 4 --canvas 512 ^
  --names char_kim_01_idle,char_kim_01_windup,char_kim_01_strike,char_kim_01_hurt --extra=--force
```

## J. ICON PHÁP BẢO (6 loại × 3 bậc = 3 lệnh, mỗi lệnh 6 icon)

```
2D mobile game item icon sheet, 6 separate fantasy item icons side-by-side in a horizontal row with VERY wide empty space between them. Chibi game-icon style, bold uniform black outlines, simple 2-tone cel shading, vibrant colors, each icon is a single object centered. The items are: a sword, a taoist robe, a storage ring, a medicine gourd, a jade protection pendant, a pair of cloud-stepping boots. All items are <BẬC>. Clearly separated, isolated on a pure solid white background #FFFFFF, no ground shadow, no text.
```

`<BẬC>`: `plain rough iron and cloth, common grade` → `phamphm` · `ornate glowing jade and silver, rare grade` → `linhbao` · `radiant gold with divine aura, legendary grade` → `tienkhi`

```powershell
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_equip_phamphm --expect 6 --canvas 256 ^
  --names equip_vukhi_1,equip_giap_1,equip_nhan_1,equip_holo_1,equip_ngocboi_1,equip_hai_1 --extra=--force
```

## K. ICON KỸ NĂNG (10 icon — 2 lệnh × 5)

```
2D mobile game skill icon sheet, 5 separate magic skill icons side-by-side in a horizontal row with VERY wide empty space between them. Chibi game-icon style, bold uniform black outlines, simple 2-tone cel shading, bright saturated colors, each icon is a single symbol centered. The icons are: a silver crescent sword-light slash, a red fire dragon head, a blue ice wave with crystals, a green thorned vine coil, a brown stone seal with cracks. Clearly separated, isolated on a pure solid white background #FFFFFF, no ground shadow, no text.
```

Lệnh 2 đổi 5 biểu tượng thành: `a golden healing ring with leaves, a purple lightning bolt, a white talisman paper with glowing runes, an orange flame wheel, a cyan water whirlpool`.

```powershell
python D:\VibeGame\2DAutoBattle\tools\grab.py --sheet sheet_skillicon_a --expect 5 --canvas 256 ^
  --names skill_kim,skill_hoa,skill_thuy,skill_moc,skill_tho --extra=--force
```

> Icon lưu vào `assets/ui/` — cần sửa `tools/build_web.py` để chép thêm thư mục này khi dùng.
