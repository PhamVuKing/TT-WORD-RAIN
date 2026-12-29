# Kế Hoạch Kỹ Thuật & Cân Bằng Game — TT WORD RAIN (Neon Cyberpunk)

Tài liệu này trình bày kiến trúc kỹ thuật, giải pháp trải nghiệm (UX/Game Feel), bảng thông số cân bằng chi tiết và lộ trình triển khai cho Web App luyện gõ tốc độ **TT WORD RAIN** theo đúng toàn bộ yêu cầu trong [prompt.md](./prompt.md).

---

## 1. Lựa Chọn Công Nghệ & Kiến Trúc Hệ Thống

Để trò chơi vận hành ở **60–120 FPS ổn định**, độ trễ bàn phím gần bằng 0, chữ hiển thị sắc nét tuyệt đối và không phụ thuộc tài nguyên âm thanh/hình ảnh bên ngoài dễ lỗi:

- **Core Stack:** **Vite + TypeScript (Strict Mode)** — gọn nhẹ, biên dịch tức thì, kiểm soát chặt chẽ kiểu dữ liệu cho thực thể game và cấu hình cân bằng.
- **Đồ họa & Vật lý hạt (Hybrid Rendering):**
  - **HiDPI HTML5 Canvas 2D (`devicePixelRatio` scaling):** Vẽ nền lưới 3D Cyber Grid, mưa neon đa tầng, vạch nguy hiểm (Danger Line), pháo đài bắn tia laser, chùm hạt nổ, sóng xung kích EMP, băng giá Freeze, và các thẻ từ rơi (Word Capsules) cùng Boss.
  - **Tối ưu khả năng đọc trên nền Neon:** Mỗi từ rơi nằm trong một **khung kính tối bán trong suốt (`rgba(6, 10, 24, 0.90)`)** có viền neon sắc nét; hiệu ứng phát sáng (bloom/glow) đặt ở khung viền thay vì làm nhòe nét chữ bên trong. Chữ sử dụng font monospace độ tương phản cao, giãn cách ký tự thoáng (`letter-spacing`), luôn căn lề an toàn `[24px .. canvasWidth - wordWidth - 24px]` để **không bao giờ bị cắt chữ ở hai mép**.
  - **HTML/CSS Glassmorphism Overlay:** Đảm nhiệm 4 màn hình/cửa sổ giao diện (Start Screen, In-Game HUD sát mép trên/dưới không che vùng rơi, Custom Wordlist Modal, Pause Modal, Game Over Screen).
- **Âm thanh (Zero-Asset Web Audio API Procedural Synthesizer):**
  - Bộ tổng hợp âm thanh thời gian thực viết trực tiếp bằng **Web Audio API**: tạo nhạc nền **Cyberpunk Synthwave/Darksynth** (tự động đẩy nhịp cao trào khi đấu Boss, lọc trầm low-pass khi kích hoạt Đóng băng hoặc Pause) và **11+ hiệu ứng âm thanh (SFX)** độ trễ `< 5ms`.
  - Hỗ trợ nút **Mute nhanh** trên HUD kèm tùy chỉnh tách biệt **Nhạc nền (BGM)** và **Hiệu ứng (SFX)**, tự động lưu vào `localStorage`.

```mermaid
flowchart TD
    KB["Keyboard Events (Direct Input)"] --> TC["TypingController (Auto-Lock & Forgiving Mistype)"]
    UI["DOM UI Layer (Start / HUD / Wordlist / Pause / GameOver)"] <--> GE["GameEngine (rAF Clamped Loop & State Machine)"]
    TC --> GE
    GE --> WM["WaveManager (Anti-Overlap Spawner & Boss Logic)"]
    GE --> ST["ScoreTracker (HP, Combo, Live WPM, Accuracy)"]
    GE --> CR["HiDPI CanvasRenderer & VFXManager"]
    GE --> AE["CyberAudioEngine (Web Audio Synth BGM & SFX)"]
    WS["WordlistService (800+ Default + Custom Parser)"] --> WM
    SS["StorageService (localStorage: HighScores, Wordlist, Audio)"] <--> GE
```

---

## 2. Cấu Trúc Thư Mục Dự Án

```text
D:\Code\TT WORD RAIN\
├── index.html                      # Khung giao diện chính, HUD trên/dưới và các Modal
├── package.json                    # Scripts: dev, build, preview, test (Vite + TypeScript + Vitest)
├── tsconfig.json                   # Cấu hình TypeScript strict
├── vite.config.ts                  # Cấu hình Vite
└── src/
    ├── main.ts                     # Khởi tạo ứng dụng, gắn sự kiện resize & visibilitychange
    ├── styles/
    │   ├── theme.css               # Hệ màu Neon Cyberpunk, biến CSS, hiệu ứng viền sáng
    │   ├── hud.css                 # Thanh HUD tối giản sát mép trên/dưới, thanh đếm ngược Freeze
    │   └── modals.css              # Start Screen, Custom Wordlist, Pause & Game Over
    ├── types/
    │   └── game.ts                 # Định nghĩa kiểu cho Entity, Boss, PowerUp, Wave, Stats, Config
    ├── config/
    │   ├── balance.ts              # Toàn bộ thông số cân bằng 3 độ khó, Wave, Power-up, Boss
    │   └── defaultWords.ts         # Kho 800+ từ tiếng Anh phân tầng (Short / Medium / Long / Elite)
    ├── core/
    │   ├── GameEngine.ts           # Vòng lặp game, quản lý trạng thái, chống nhảy frame (dt clamp)
    │   ├── TypingController.ts     # Tự khóa mục tiêu gần đáy nhất, gõ sai không mất tiến độ, hủy khóa
    │   ├── WaveManager.ts          # Điều phối Wave, chia làn chống đè chữ, cảnh báo & đấu Boss
    │   └── ScoreTracker.ts         # Máu (HP), Combo nhân điểm, WPM chuẩn (trừ thời gian Pause), Accuracy
    ├── rendering/
    │   ├── CanvasRenderer.ts       # Điều phối vẽ HiDPI, rung màn hình (Screen Shake), chớp đỏ viền
    │   ├── BackgroundFX.ts         # Mưa Neon đa lớp, lưới Cyber Grid chiều sâu, phủ băng Freeze
    │   ├── EntityRenderer.ts       # Vẽ thẻ từ thường, khung ngắm khóa mục tiêu, Power-up, Boss & HP Boss
    │   └── VFXManager.ts           # Súng laser đáy màn hình, tia laser, tia lửa, hạt nổ neon, sóng EMP, điểm bay
    ├── audio/
    │   └── CyberAudioEngine.ts     # Nhạc nền Cyberpunk & 11+ SFX bằng Web Audio API
    ├── services/
    │   ├── WordlistService.ts      # Lọc & nạp từ tùy chỉnh (Paste / .txt), trộn từ, chống lặp từ
    │   └── StorageService.ts       # Lưu High Score riêng theo 3 độ khó, bộ từ đã nạp & cài đặt âm thanh
    └── ui/
        └── UIManager.ts            # Đồng bộ dữ liệu HUD mượt mà, điều khiển chuyển màn hình & Modal
```

---

## 3. Kế Hoạch Cân Bằng Game Chi Tiết (Game Balance)

> [!IMPORTANT]
> **Chuẩn hóa tốc độ rơi theo chiều cao màn hình:** Tốc độ rơi được tính theo **Thời gian rơi từ đỉnh xuống Vạch Nguy Hiểm (Time-to-Impact)** thay vì số pixel cố định. Nhờ đó, độ khó hoàn toàn công bằng dù người chơi mở trên màn hình laptop 720p hay màn hình lớn 1080p/2K.

### 3.1. Bảng Thông Số 3 Mức Độ Khó (Easy / Normal / Hard)

| Thông số | Easy (Làm quen) | Normal (Cân bằng) | Hard (Thử thách) |
| :--- | :---: | :---: | :---: |
| **Máu tối đa (Max HP)** | **150 HP** | **100 HP** | **75 HP** |
| **Sát thương từ thường chạm đáy** | **-12 HP** (~13 lần lọt) | **-15 HP** (~7 lần lọt) | **-18 HP** (~4–5 lần lọt) |
| **Sát thương Boss chạm đáy** | **-35 HP** (~23% Max HP) | **-40 HP** (40% Max HP) | **-40 HP** (~53% Max HP) |
| **Thời gian rơi cơ bản (Wave 1)** | **13.5 giây** (~55 px/s*) | **10.5 giây** (~72 px/s*) | **8.2 giây** (~92 px/s*) |
| **Tốc độ tăng thêm mỗi Wave** | `+5.5% / Wave` (trần 7.0s) | `+7.0% / Wave` (trần 5.2s) | `+8.5% / Wave` (trần 4.2s) |
| **Nhịp sinh từ cơ bản (Wave 1)** | Mỗi **2.40s** (sàn 1.25s) | Mỗi **1.85s** (sàn 0.95s) | Mỗi **1.40s** (sàn 0.72s) |
| **Số từ tối đa cùng lúc (Wave 1 → Cao)** | `5 → 10` từ | `7 → 13` từ | `9 → 16` từ |
| **Phân bổ từ Wave 1 (Ngắn/Vừa/Dài/Khó)** | `70% / 25% / 5% / 0%` | `45% / 45% / 10% / 0%` | `20% / 50% / 25% / 5%` |
| **Hệ số nhân điểm độ khó (`DiffMult`)** | **×1.0** | **×1.5** | **×2.2** |

*\*Quy đổi tham chiếu ở vùng rơi cao 750px (màn hình 1080p).*

### 3.2. Công Thức Combo & Tính Điểm

- **Tích lũy Combo:** Mỗi ký tự gõ đúng liên tiếp cộng `+1 Combo`. Gõ sai phím hoặc để lọt từ mất máu sẽ reset Combo về `0`. **Chủ động hủy khóa (`Tab` / `Esc`) KHÔNG làm mất Combo** để khuyến khích phản xạ đổi mục tiêu chiến thuật.
- **Bậc hệ số nhân Combo (`ComboMult`):**
  - `0 – 9`: **×1.0**
  - `10 – 24`: **×1.5**
  - `25 – 49`: **×2.0**
  - `50 – 79`: **×2.5**
  - `80 – 119`: **×3.0**
  - `120+`: **×4.0 (OVERDRIVE)**
- **Điểm tiêu diệt từ:** `Điểm = round((Số_ký_tự × 10 + Wave × 5) × ComboMult × DiffMult)`
- **Thưởng hạ gục Boss:** `Điểm_Boss = round((500 + Wave × 150) × DiffMult)` (cộng thêm điểm của từng từ trong chuỗi Boss).

### 3.3. Thông Số 3 Loại Power-up (Kích hoạt tức thì khi gõ xong)

- **Tần suất xuất hiện:** Xác suất **14%** sau mỗi cụm tối thiểu 4 từ thường (cơ chế bảo hiểm đảm bảo mỗi Wave có ít nhất 1–2 Power-up; khi `HP < 50%`, trọng số xuất hiện **Heal** tự động tăng nhẹ để tạo cơ hội lật kèo).
- **Nếu từ Power-up rơi chạm đáy mà chưa gõ:** Tự tan biến nhẹ nhàng, **KHÔNG trừ máu** và **KHÔNG mất Combo** (đúng quy tắc chỉ từ thường/Boss gây mất máu).

| Power-up | Nhận diện thị giác | Thông số & Cơ chế chi tiết |
| :--- | :--- | :--- |
| **1. Đóng băng (Freeze)** | Khung lục giác xanh băng (`#00E5FF`), icon `❄`, nhãn `[FREEZE]` | • **Thời lượng:** **6.0s** (Easy) / **5.0s** (Normal) / **4.5s** (Hard).<br>• Giảm **90% tốc độ rơi** của mọi từ & Boss (chuyển động siêu chậm 10%) và giảm 80% tốc độ sinh từ mới trong thời gian đóng băng.<br>• Phủ viền tuyết/băng quanh màn hình + thanh đếm ngược thời gian hiệu lực trên HUD (0.8s cuối rã đông mượt). Nếu nhặt thêm Freeze khi đang có hiệu lực sẽ làm đầy lại thời gian. |
| **2. Bom xung điện (EMP Bomb)** | Khung cảnh báo vàng cam (`#FFB800`), icon `⚡`, nhãn `[EMP]` | • Phóng sóng xung kích quét toàn màn hình, **tiêu diệt toàn bộ từ thường** đang có và cộng đủ điểm cơ bản cho từng từ (giữ nguyên các từ Power-up khác trên màn hình để người chơi không mất quyền lợi).<br>• **Tương tác với Boss:** Gây sát thương trực tiếp bằng **25% Máu tối đa của Boss** (giới hạn luôn chừa lại tối thiểu `10% HP` / từ cuối cùng để người chơi tự tay kết liễu), đồng thời làm **choáng đẩy lùi Boss lên trên 30px trong 1.5s**. |
| **3. Hồi máu (Heal)** | Khung xanh ngọc sinh học (`#00FF88`), icon `✚`, nhãn `[HEAL]` | • **Lượng hồi:** **+35 HP** (Easy) / **+25 HP** (Normal) / **+20 HP** (Hard), tối đa bằng Max HP của độ khó hiện tại.<br>• **Khi đã đầy máu (hoặc hồi dư):** Lượng máu dư tự động quy đổi thành điểm thưởng **Overheal Bonus (`tối đa +300 × DiffMult`)** kèm chữ nổi vàng kim. |

### 3.4. Hệ Thống Wave & Đấu Boss Song Song

1. **Định mức Wave thường:** Số từ thường mỗi Wave = `12 + (Wave - 1) × 4` (tối đa `36` từ/Wave để nhịp chơi không bị lê thê). Thanh tiến độ **"BOSS APPROACH"** hiển thị trực tiếp trên HUD.
2. **Cảnh báo Boss (`2.2 giây`):** Khi hoàn tất đợt từ đầu Wave, màn hình chớp viền đỏ, rung nhẹ, còi báo động vang lên kèm banner `⚠ WARNING: CYBER BOSS DETECTED ⚠`.
3. **Thông số Boss:**
   - **Số lượng từ trong chuỗi Boss:**
     - **Easy:** `3` từ (Wave 1), tăng dần lên tối đa `9` từ ở Wave cao.
     - **Normal:** `4` từ (Wave 1), `+1` từ mỗi Wave (tối đa `10` từ).
     - **Hard:** `5` từ (Wave 1), `+1` từ mỗi Wave (tối đa `12` từ).
   - **Cơ chế máu & phản lực Boss:** Tổng máu Boss chia đều cho số từ trong chuỗi. Mỗi khi gõ xong 1 từ của Boss: Boss nổ tia lửa, giảm thanh máu tương ứng, **bị đẩy giật lùi nhẹ lên trên (`22px`)** tạo cảm giác uy lực, mở khóa và chuyển ngay sang từ kế tiếp. (Nếu trúng thêm EMP `25% HP`, số từ cần gõ để máu Boss về `0` sẽ giảm tương ứng một cách đồng bộ).
   - **Thời gian di chuyển của Boss:** `22s – 26s` từ đỉnh xuống đáy (chưa tính các nhịp bị người chơi bắn đẩy lùi hoặc đóng băng).
   - **Áp lực từ thường rơi song song:** Trong suốt pha Boss, từ thường (và đôi khi Power-up cứu viện) tiếp tục rơi ở **2 làn trái/phải quanh Boss** với tần suất bằng **65% nhịp độ Wave hiện tại**, tránh đè lên khung Boss nhưng buộc người chơi liên tục cân nhắc giữa dọn từ sát đáy và dồn sát thương hạ Boss.
   - **Boss chạm đáy:** Gây sát thương lớn (`-35` đến `-40 HP`), rung mạnh & chớp đỏ màn hình. Nếu `HP > 0`, pha Boss kết thúc và chuyển mượt sang Wave tiếp theo.

---

## 4. Giải Quyết Các Tình Huống Trải Nghiệm Tinh Tế (UX Edge Cases)

1. **Phối hợp phím `Tab`, `Esc` và `Alt+P` (Không bao giờ bị Pause nhầm khi đang gõ nhanh):**
   - Phím **`Tab`** (hoặc `Backspace`): Hủy khóa từ hiện tại ngay lập tức (đặt lại tiến độ từ vừa bỏ khóa về đầu để lần sau khóa lại đúng chữ cái đầu tiên).
   - Phím **`Esc`**: Nếu **đang khóa một từ** → ưu tiên **Hủy khóa từ đó**; nếu **không khóa từ nào** → mở **Màn hình Tạm dừng (Pause)**.
   - Phím **`Alt+P`** (hoặc nút `Pause` trên HUD): Mở/đóng **Pause** ngay lập tức trong mọi trường hợp (**không** gán phím chữ `P` đơn lẻ để tránh xung đột khi đang gõ các từ tiếng Anh có chứa chữ `p` như `plasma`, `protocol`). Tương tự, dùng **`Alt+M`** hoặc nút trên HUD để bật/tắt âm thanh nhanh.
2. **Chống đè chữ & Chống lặp từ (Spatial Lane Spawner & Shuffle-Bag):**
   - Màn hình chia thành các dải làn linh hoạt; trước khi sinh từ mới, hệ thống đo chiều rộng thực tế trên Canvas và kiểm tra khoảng cách an toàn với các từ đang ở vùng đỉnh (tránh từ rơi nhanh đè lên từ rơi chậm cùng cột).
   - Bộ chọn từ sử dụng hàng đợi nhớ 60 từ gần nhất để hạn chế lặp từ, đồng thời ưu tiên chọn từ có **chữ cái đầu chưa xuất hiện quá nhiều** trên màn hình giúp cơ chế Auto-Lock cực kỳ nhạy và chuẩn xác.
3. **Chống thua oan khi chuyển Tab / Cửa sổ:**
   - Lắng nghe đồng thời `document.visibilitychange` và `window.blur` để **tự động chuyển sang trạng thái Pause** ngay khi người chơi rời tab/cửa sổ, kết hợp giới hạn `deltaTime <= 50ms` trong vòng lặp `requestAnimationFrame`. Thời gian Pause cũng được loại trừ hoàn toàn khỏi mẫu số tính **WPM**.
4. **An toàn tuyệt đối cho Custom Wordlist:**
   - Tách từ thông minh theo dòng mới, dấu phẩy, chấm phẩy, tab hoặc khoảng trắng; chuẩn hóa chữ thường, loại bỏ ký tự rác/khoảng trắng thừa, khử trùng lặp, giới hạn độ dài từ hợp lý (`1–22` ký tự) để luôn hiển thị gọn đẹp trên màn hình.
   - Nếu người chơi tải file `.txt` rỗng hoặc toàn ký tự không hợp lệ, hiển thị thông báo rõ ràng và tự giữ chế độ từ mặc định an toàn.

---

## 5. Lộ Trình Triển Khai & Kiểm Chứng (Implementation Phases)

1. **Bước 1 — Khởi tạo dự án & Cấu hình nền tảng:** Thiết lập Vite + TypeScript, hệ thống kiểu dữ liệu, bảng cân bằng `balance.ts`, kho 800+ từ vựng `defaultWords.ts`, `StorageService` và `WordlistService`.
2. **Bước 2 — Lõi Gameplay & Điều khiển gõ phím:** Xây dựng `GameEngine`, `TypingController` (Auto-Lock từ gần đáy nhất, Forgiving Mistype, hủy khóa), `WaveManager` (Wave, Power-up, Boss + từ rơi song song) và `ScoreTracker` (HP, Combo, WPM, Accuracy).
3. **Bước 3 — Đồ họa Neon Cyberpunk & Hiệu ứng (HiDPI Canvas):** Hoàn thiện lưới Cyber Grid, mưa neon, súng laser + tia năng lượng bắn trúng từng ký tự, chùm hạt nổ neon, sóng EMP, phủ băng Freeze, khung Boss và rung/chớp màn hình.
4. **Bước 4 — Hệ thống Âm thanh Web Audio Synth:** Lập trình nhạc nền Cyberpunk biến thiên theo pha đấu Boss/Freeze cùng đầy đủ 11+ SFX và bộ nút điều khiển Mute (BGM / SFX).
5. **Bước 5 — Hoàn thiện 4 Màn hình UI & Custom Wordlist:** Xây dựng Start Screen, In-Game HUD tinh gọn, Modal nạp từ riêng (dán chữ + tải `.txt` + 2 chế độ trộn/riêng + khôi phục mặc định), Pause (kèm auto-pause khi đổi tab) và Game Over (huy hiệu New High Score + bảng thống kê chi tiết).
6. **Bước 6 — Kiểm thử tự động & Chạy xác thực:** Viết unit test (`Vitest`) kiểm tra logic khóa mục tiêu, xử lý gõ sai, nạp file từ vựng, tính sát thương EMP/Boss; kiểm tra build sạch (`tsc && vite build`) và chạy thử nghiệm thực tế.
