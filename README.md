# Vạn Cổ Tiên Tông — Ngũ Hành Phong Thần

Idle RPG thẻ tướng 2D giả 3D (2.5D), chủ đề Tu Tiên Ngũ Hành.
Bản chơi thử: **https://vancotientong.web.app**

## Cấu trúc

```
assets/
  style_ref/     ảnh mẫu phong cách
  raw/           ảnh gốc xuất từ Google Flow (không đẩy lên git)
  processed/     PNG đã tách nền, cắt rời, canvas chuẩn  <- tài nguyên game
  backgrounds/   ảnh nền chiến trường
  database.json  sinh tự động từ tools/build_database.py
prototype_web/   mã nguồn game (PixiJS 8, vendor sẵn)
tools/           pipeline xử lý ảnh + build
docs/            kế hoạch, roster 20 nhân vật, bộ prompt Google Flow
```

## Pipeline tài nguyên

```powershell
# 1. tách nền + cắt sheet ngang thành từng nhân vật nguyên khối
python tools\process_sheets.py --in assets\raw\sheet_char_kim_raw.png `
  --expect 3 --canvas 512 --names char_kim_01_t1,char_kim_01_t2,char_kim_01_t3 --force

# hoặc lấy thẳng ảnh vừa tải từ Google Flow
python tools\grab.py --sheet sheet_char_kim_02 --expect 3 --canvas 512 `
  --names char_kim_02_t1,char_kim_02_t2,char_kim_02_t3 --extra=--force

# 2. cập nhật database theo tài nguyên thực tế
python tools\build_database.py
```

Script **không bao giờ cắt rời tay/chân**: mỗi file là một nhân vật nguyên khối.
Nếu số cụm tìm được khác `--expect`, script dừng và không ghi file sai.

## Dựng bản web + deploy

```powershell
python tools\build_web.py --optimize   # gom vào public/ và nén PNG (giữ nguyên alpha)
firebase deploy --only hosting
```

## Hệ thống tu luyện

- **Tài nguyên rơi từ ải:** Linh Thạch (nâng kỹ năng), Đan Dược EXP (tăng cấp), mảnh trang bị (6 loại).
- **Bảng chi tiết tướng:** 4 kỹ năng nâng cấp bằng Linh Thạch + 6 ô trang bị quanh nhân vật.
- **Cổng tiến hóa:** phải lắp **đủ 6 trang bị** và đạt mốc cấp thì nút *Tăng Bậc* mới mở.
  Tăng bậc hấp thụ cả 6 món. Ngoại hình **chỉ** đổi khi vượt đại cảnh giới
  (Luyện Khí → Kim Đan → Hóa Thần), tức là 2 lần trong 8 bậc.
- Tiến trình lưu `localStorage` kèm checksum; save bị sửa tay sẽ bị từ chối.

## Tiến độ tài nguyên

Chạy `python tools\build_database.py` để xem số liệu hiện tại.
Bộ prompt cho phần còn lại nằm ở `docs/FLOW_PROMPTS.md`.
