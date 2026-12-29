# TT WORD RAIN — Neon Cyberpunk Typing Game

Web App luyện gõ tốc độ mang phong cách **Neon Cyberpunk** xây dựng bằng **Vite + TypeScript + HiDPI HTML5 Canvas 2D + Web Audio API Synth**.

🎮 **Chơi trực tuyến (GitHub Pages):** https://phamvuking.github.io/TT-WORD-RAIN/

---

## Tính năng nổi bật

- **Gõ trực tiếp & Auto Target Locking:** Không cần click vào ô nhập; gõ phím là tự động khóa vào từ gần Vạch Nguy Hiểm nhất (từ thường, Power-up và từ hiện tại của Boss).
- **Forgiving Mistype:** Gõ sai chỉ báo rung/nháy đỏ nhẹ, ghi nhận vào độ chính xác (%) và **không làm mất tiến độ** các ký tự đã gõ đúng.
- **3 Power-up kích hoạt tức thì:**
  - `❄ FREEZE`: Giảm 90% tốc độ rơi tạm thời kèm viền băng giá và thanh đếm ngược trên HUD.
  - `⚡ EMP BOMB`: Sóng xung kích xóa toàn bộ từ thường (vẫn cộng điểm), gây 25% sát thương Max HP lên Boss và làm choáng đẩy lùi.
  - `✚ HEAL`: Hồi máu (nếu đầy máu sẽ quy đổi phần dư thành điểm thưởng **Overheal Bonus**).
- **Hệ thống Wave & Đấu Boss song song:** Tiến trình Wave tăng áp lực dần, cảnh báo Boss, Boss mang chuỗi nhiều từ liên tiếp kèm thanh máu & phản lực giật lùi trong khi từ thường vẫn tiếp tục rơi song song.
- **3 Độ khó & Kỷ lục riêng:** `Easy (150 HP)`, `Normal (100 HP)`, `Hard (75 HP)` với High Score lưu độc lập theo độ khó trong `localStorage`.
- **Kho 800+ từ tiếng Anh & Custom Wordlist:** Dán từ trực tiếp hoặc tải file `.txt`, hỗ trợ chế độ **Chỉ dùng từ tự nạp** hoặc **Trộn chung mặc định**, tự lọc dữ liệu sạch và lưu bền vững.
- **Âm thanh Cyberpunk Web Audio Synth:** Nhạc nền Synthwave biến thiên theo pha đấu Boss / Freeze cùng 13 hiệu ứng âm thanh độ trễ cực thấp và nút tắt/bật riêng Master / BGM / SFX.
- **Chống thua oan:** Tự động tạm dừng (và đóng băng đồng hồ WPM) ngay khi người chơi chuyển tab hoặc rời cửa sổ.

## Điều khiển

- **Gõ trực tiếp:** Khóa và bắn tia laser phá hủy từ.
- **`Tab` / `Backspace`:** Hủy khóa mục tiêu hiện tại (giữ nguyên Combo).
- **`Esc`:** Hủy khóa nếu đang khóa từ, hoặc bật/tắt **Pause** nếu chưa khóa từ nào.
- **`Alt + P`:** Bật/tắt **Pause** bất kỳ lúc nào.
- **`Alt + M`:** Bật/tắt toàn bộ âm thanh.
- **`Enter`:** Bắt đầu nhanh từ màn hình chính.

## Chạy và kiểm thử cục bộ

```bash
npm install
npm run dev      # Khởi chạy môi trường phát triển
npm test         # Chạy toàn bộ unit tests (Vitest)
npm run build    # Kiểm tra TypeScript & build bản sản xuất
npm run preview  # Xem trước bản build sản xuất
```

Xem chi tiết yêu cầu tại [prompt.md](./prompt.md) và thiết kế kỹ thuật + thông số cân bằng tại [plan.md](./plan.md).
