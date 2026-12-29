# MỤC TIÊU DỰ ÁN
Hãy xây dựng một **Web App game luyện gõ tốc độ** mang phong cách **Neon Cyberpunk** (lấy cảm hứng từ *Word Rain* nhưng mở rộng thêm Power-up, Wave/Boss, độ khó, High Score và nạp từ vựng tùy chỉnh).

**Lưu ý về phân công:** Prompt này chỉ quy định chi tiết yêu cầu về **sản phẩm, hình thức, luật chơi và trải nghiệm người dùng (UX/Game Feel)**. Về mặt kỹ thuật (kiến trúc, công nghệ web, cách tổ chức mã nguồn, cách tạo đồ họa và âm thanh), hãy để bạn tự lên kế hoạch và lựa chọn phương án tối ưu nhất sao cho trò chơi vận hành mượt mà, ổn định và đạt trọn vẹn trải nghiệm mô tả bên dưới.

---

# 1. CƠ CHẾ GÕ CHỮ & ĐIỀU KHIỂN CỐT LÕI
- **Gõ trực tiếp không cần ô nhập:** Khi vào màn chơi, người chơi chỉ cần gõ thẳng trên bàn phím mà không phải click chuột vào bất kỳ ô văn bản nào.
- **Tự động khóa mục tiêu (Auto Target Locking):**
  - Khi chưa khóa từ nào và người chơi gõ một chữ cái: hệ thống tự động tìm tất cả các từ đang có trên màn hình (gồm cả từ thường, từ Power-up và từ hiện tại của Boss) bắt đầu bằng chữ cái đó (không phân biệt hoa/thường), và **khóa ngay vào từ nằm gần đáy màn hình nhất** (nguy hiểm nhất).
  - Từ đang bị khóa phải có dấu hiệu nhận diện thật rõ (viền sáng nổi bật, khung ngắm hoặc hào quang khác biệt) so với các từ khác.
  - Phần ký tự đã gõ đúng trên từ phải đổi màu phát sáng rõ ràng, phân tách tức thì với phần ký tự còn lại cần gõ.
- **Xử lý khi gõ sai (Forgiving Mistype):**
  - Khi đang khóa một từ mà người chơi gõ nhầm ký tự tiếp theo: chỉ kích hoạt **phản hồi báo lỗi nhẹ** (từ hơi rung/nháy đỏ nhẹ + âm thanh báo sai nhẹ), ghi nhận lỗi này để tính **Độ chính xác (%)**, và **KHÔNG làm mất tiến độ các ký tự đã gõ đúng** của từ đang khóa.
  - Người chơi có thể tiếp tục gõ đúng ký tự kế tiếp ngay lập tức.
  - Hỗ trợ một phím hủy khóa mục tiêu (như `Esc` hoặc `Tab`) phòng trường hợp người chơi muốn chủ động đổi sang xử lý một từ khác đang sắp chạm đáy.
- **Hoàn thành từ:** Ngay khi gõ xong ký tự cuối cùng, từ bị tiêu diệt lập tức, cộng điểm theo công thức Combo và mở khóa để sẵn sàng gõ từ tiếp theo.

---

# 2. HỆ THỐNG SINH MỆNH (HP), ĐIỂM SỐ & CHỈ SỐ
- **Sinh mệnh (HP / Số mạng):**
  - Game sử dụng hệ thống **Máu (HP)** hiển thị rõ trên màn hình.
  - Mỗi khi một từ thường rơi chạm **vạch nguy hiểm ở đáy màn hình**, từ đó biến mất kèm hiệu ứng cảnh báo và người chơi bị trừ máu.
  - Trò chơi chỉ kết thúc (**Game Over**) khi HP tụt về 0.
- **Combo & Tính điểm:**
  - Gõ chính xác liên tiếp sẽ tích lũy **chuỗi Combo**, làm tăng hệ số nhân điểm.
  - Hệ số điểm cũng thay đổi theo mức độ khó đang chơi.
- **Thống kê trực tiếp:** Theo dõi và cập nhật mượt mà trong lúc chơi:
  - **Điểm số hiện tại** và **Kỷ lục (High Score)**.
  - **Combo** (kèm hệ số nhân).
  - **Tốc độ gõ (WPM)**.
  - **Độ chính xác (%)**.

---

# 3. HỆ THỐNG POWER-UP (TỪ ĐẶC BIỆT)
Thỉnh thoảng trong lúc chơi sẽ xuất hiện các từ Power-up rơi xuống cùng các từ thường. Mỗi loại Power-up phải có **màu sắc, khung phát sáng và biểu tượng đặc trưng riêng** để người chơi nhìn thoáng qua là nhận ra ngay.

**Quy tắc kích hoạt:** Power-up **kích hoạt NGAY LẬP TỨC** ngay khi người chơi gõ hoàn thành từ đó:
1. **Đóng băng (Freeze):** Làm đứng yên hoặc chậm mạnh toàn bộ các từ đang rơi trên màn hình trong một khoảng thời gian ngắn; có hiệu ứng thị giác băng giá quanh màn hình và thanh/đồng hồ đếm ngược thời gian hiệu lực.
2. **Bom xóa màn hình (EMP Bomb):** Kích hoạt hiệu ứng sóng xung kích quét toàn màn hình, tiêu diệt toàn bộ các từ thường đang hiện diện (vẫn tính điểm cho người chơi). Nếu đang có Boss trên màn hình, Bom gây ra một lượng sát thương đáng kể lên Boss (nhưng không phá hỏng trải nghiệm đấu Boss).
3. **Hồi máu (Heal):** Hồi lại máu (HP) cho người chơi (tối đa đến mức máu tối đa của độ khó hiện tại; nếu đang đầy máu thì quy đổi thành điểm thưởng).

---

# 4. HỆ THỐNG SÓNG TỪ (WAVE) & TỪ BOSS ĐẶC BIỆT
- **Tiến trình theo Wave:** Trò chơi chia thành từng **Wave** nối tiếp nhau (Wave 1, Wave 2, Wave 3...). Sau mỗi Wave, áp lực tăng dần hợp lý (tốc độ rơi nhanh hơn, mật độ từ dày hơn, xuất hiện nhiều từ dài và khó hơn). Trên giao diện có hiển thị Wave hiện tại và tiến độ sắp gặp Boss.
- **Xuất hiện Boss:**
  - Khi kết thúc phần từ thường của một Wave, kích hoạt **cảnh báo Boss** rõ rệt (banner cảnh báo, màn hình chớp đỏ, rung nhẹ và còi báo động) rồi Boss xuất hiện.
  - **Ngoại hình Boss:** Nổi bật hơn hẳn từ thường (kích thước lớn, hiệu ứng năng lượng cyberpunk đậm nét) và có **thanh máu (HP Bar)** gắn rõ trên Boss.
- **Cơ chế chiến đấu với Boss:**
  - Boss mang một **chuỗi nhiều từ liên tiếp** (số lượng và độ khó của chuỗi từ tăng dần ở các Wave sau).
  - Mỗi khi người chơi gõ xong một từ trong chuỗi: Boss nhận sát thương (nổ tia lửa, nháy hiệu ứng trúng đòn, giảm thanh máu, có thể bị đẩy lùi nhẹ lên trên để tạo cảm giác phản lực) và lập tức chuyển sang từ kế tiếp trong chuỗi.
  - **Áp lực song song (Rất quan trọng):** Trong suốt thời gian Boss xuất hiện, **các từ thường vẫn tiếp tục rơi song song** để tạo áp lực, buộc người chơi phải linh hoạt giữa việc dọn các từ thường sắp chạm đáy và dồn sát thương vào Boss.
- **Kết quả pha Boss:**
  - **Hạ gục Boss:** Khi gõ xong toàn bộ chuỗi từ và thanh máu Boss về 0 -> hiệu ứng nổ lớn, thưởng điểm hậu hĩnh, thông báo vượt Wave rồi chuyển sang Wave kế tiếp.
  - **Boss chạm đáy:** **KHÔNG thua ngay lập tức**; Boss sẽ gây lượng sát thương **trừ nhiều máu hơn từ thường** (chỉ Game Over nếu lượng máu còn lại tụt về 0), kèm rung màn hình và chớp đỏ mạnh, sau đó kết thúc pha Boss để nhịp chơi tiếp tục tự nhiên.

---

# 5. ĐỘ KHÓ, BỘ TỪ VỰNG & TỰ NẠP DANH SÁCH TỪ RIÊNG
- **3 mức độ khó chọn từ màn hình chính:**
  - **Easy:** Tốc độ rơi nhẹ nhàng, lượng máu tối đa cao hơn, tần suất từ vừa phải, phù hợp làm quen.
  - **Normal:** Cân bằng giữa tốc độ, lượng máu và nhịp tăng tiến Wave.
  - **Hard:** Tốc độ rơi nhanh, mật độ từ cao, lượng máu ít hơn, từ dài xuất hiện sớm hơn, hệ số điểm cao hơn.
- **Bộ từ vựng mặc định:** Tiếng Anh, phong phú và ít lặp lại trong cùng một ván, phân bố tự nhiên từ **từ ngắn đến từ dài** theo tiến trình độ khó và Wave.
- **Tính năng tự nạp Danh sách từ riêng (Custom Wordlist):**
  - Có khu vực cấu hình rõ ràng, dễ thao tác ngay từ màn hình chính.
  - Hỗ trợ **2 cách nhập:**
    1. **Dán trực tiếp** danh sách từ vào ô nhập văn bản (chấp nhận ngăn cách theo từng dòng, dấu phẩy hoặc khoảng trắng).
    2. **Tải lên file `.txt`** từ máy tính.
  - Cho phép người chơi chọn rõ giữa **2 chế độ sử dụng:**
    - **Chỉ chơi bằng bộ từ tự nạp.**
    - **Trộn chung bộ từ tự nạp với bộ từ mặc định.**
  - Tự động lọc sạch dữ liệu đầu vào (bỏ dòng trống, khoảng trắng thừa, xử lý an toàn nếu file rỗng hoặc chứa ký tự không hợp lệ), hiển thị số từ hợp lệ đang có, nút **Khôi phục mặc định**, và **tự động ghi nhớ** bộ từ người chơi đã nạp cho những lần mở lại sau.
- **Lưu kỷ lục (High Score):** Tự động lưu kỷ lục cao nhất giữa các lần chơi (ưu tiên phân tách theo từng mức độ khó Easy / Normal / Hard) và hiển thị nổi bật khi người chơi lập kỷ lục mới.

---

# 6. HÌNH THỨC (NEON CYBERPUNK), HIỆU ỨNG & ÂM THANH
- **Thẩm mỹ tổng thể:** Phong cách **Neon Cyberpunk** trên nền tối sâu tương phản cao với các gam neon sắc nét (cyan, magenta, tím điện, xanh neon, cam/đỏ cảnh báo).
  - **Nguyên tắc ưu tiên khả năng đọc:** Dù hiệu ứng phát sáng mạnh và sống động, chữ rơi phải luôn rõ nét, khoảng cách ký tự thoáng, không bị chói nhòe hay chồng đè lên nhau làm người chơi nhìn nhầm khi gõ nhanh; không để từ rơi bị cắt chữ ở hai mép trái/phải màn hình.
- **Không gian & Bối cảnh:**
  - Nền tối có **các vệt mưa neon rơi** kết hợp **lưới cyberpunk (cyber grid)** tạo chiều sâu không gian.
  - Có **vạch nguy hiểm (Danger Line)** phát sáng ở vùng đáy để người chơi dễ căn khoảng cách trước khi mất máu.
- **Hiệu ứng phản hồi (Game Feel):**
  - **Khi gõ đúng mỗi ký tự:** Bắn **tia laser/tia năng lượng** từ khu vực đáy màn hình hướng lên đúng từ đang khóa, kèm tia lửa phát sáng tại điểm trúng.
  - **Khi gõ xong một từ:** Từ **vỡ nổ thành chùm hạt neon** rực rỡ kèm con số điểm thưởng bay lên.
  - **Khi mất máu hoặc có cảnh báo Boss:** **Rung màn hình (screen shake)** và **chớp đỏ viền màn hình** tạo cảm giác căng thẳng tức thì.
- **Âm thanh (Sound & Music):**
  - Có **nhạc nền phong cách cyberpunk** tạo cảm giác cuốn hút khi chơi.
  - Có **hiệu ứng âm thanh đầy đủ** cho: gõ đúng phím, gõ sai phím, nổ/hoàn thành từ, kích hoạt từng Power-up (Đóng băng, Bom, Hồi máu), còi cảnh báo Boss, Boss trúng đòn/bị hạ gục, mất máu và Game Over.
  - Có nút **Mute (Bật/Tắt âm thanh)** dễ thấy và dễ thao tác ngay cả khi đang chơi (nếu tiện có thể tách riêng bật/tắt Nhạc nền và Hiệu ứng).

---

# 7. CÁC MÀN HÌNH & LUỒNG TRẢI NGHIỆM NGƯỜI DÙNG
1. **Màn hình chính (Start Screen):**
   - Tiêu đề game mang đậm chất Neon Cyberpunk.
   - Bộ chọn **3 mức độ khó** (Easy / Normal / Hard) kèm mô tả ngắn sự khác biệt.
   - Hiển thị **High Score** tương ứng.
   - Nút mở cửa sổ **Danh sách từ riêng (Custom Wordlist)** (hiển thị trạng thái đang dùng từ mặc định hay từ tùy chỉnh).
   - Chú thích trực quan ngắn gọn về 3 loại Power-up và phím điều khiển.
   - Nút **Bắt đầu (Start Game)** nổi bật.
2. **Màn hình trong trận (In-Game HUD):**
   - Bố cục tinh gọn đặt sát mép trên/dưới, **tuyệt đối không che khuất vùng chữ rơi**.
   - Hiển thị: Điểm số, High Score, Combo nhân điểm, Wave hiện tại, thanh Máu (HP), WPM, Độ chính xác (%), thanh đếm ngược khi Đóng băng đang hiệu lực, nút Pause và nút Mute.
3. **Màn hình Tạm dừng (Pause):**
   - Mở bằng nút trên màn hình hoặc phím tắt; đóng băng hoàn toàn nhịp rơi của chữ.
   - Tùy chọn: Tiếp tục chơi, Chơi lại từ đầu, Về màn hình chính, Bật/Tắt âm thanh.
   - **Trải nghiệm chống thua oan:** Khi người chơi chuyển sang tab/cửa sổ khác rồi quay lại, game cần tự động tạm dừng hoặc giữ nguyên trạng thái rơi để không bị tụt máu bất ngờ.
4. **Màn hình Kết thúc (Game Over):**
   - Hiển thị thông báo kết thúc ấn tượng, gắn huy hiệu nổi bật nếu người chơi phá **Kỷ lục mới (New High Score)**.
   - Bảng tổng kết chỉ số ván chơi: Tổng điểm, Wave đạt được, WPM trung bình, Độ chính xác (%), Combo cao nhất, tổng số từ đã tiêu diệt.
   - Nút **Chơi lại ngay** (giữ nguyên độ khó và bộ từ hiện tại) và nút **Về màn hình chính**.

---

# CÁCH LÀM VIỆC MONG MUỐN
Trước khi bắt tay vào viết code (hoặc ngay trong bước lập kế hoạch của bạn), hãy trình bày **kế hoạch kỹ thuật và cân bằng game** (cấu trúc dự án, thông số dự kiến cho 3 độ khó, lượng máu, thời lượng Freeze, sát thương Boss) sau đó triển khai đầy đủ bản chơi được ngay khi tôi duyệt kế hoạch.