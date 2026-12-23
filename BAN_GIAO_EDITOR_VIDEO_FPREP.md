# BÀN GIAO TÀI LIỆU & KỊCH BẢN QUAY VIDEO GIỚI THIỆU WEBSITE FPREP

> **Website:** https://www.fprep.com.vn  
> **Mục tiêu:** Quay màn hình và dựng video giới thiệu nền tảng ôn luyện & thi thử **FPREP** trên đầy đủ **3 vai trò**: **Học sinh (Student)**, **Giáo viên (Teacher)** và **Quản trị viên (Admin)**.

---

## 1. Thông Tin Truy Cập (Chỉ cần 1 tài khoản Admin duy nhất)

Hệ thống đã cấu hình cho phép **tài khoản Admin** xem và chuyển đổi trực tiếp giữa **3 góc nhìn (`Admin` | `Giáo viên` | `Học sinh`)** ngay trên thanh menu trên cùng (hoặc truy cập thẳng từng đường dẫn `/dashboard/admin`, `/dashboard/teacher`, `/dashboard/student`), không cần đổi nhiều tài khoản:

| Hạng mục | Thông tin |
| :--- | :--- |
| **Trang đăng nhập** | https://www.fprep.com.vn (bấm **Đăng nhập bằng Google**) |
| **Email Google được cấp quyền Admin** | `[Điền 1 email Google của Admin/Editor tại đây]` |
| **Chuyển đổi góc nhìn** | Sau khi đăng nhập, bấm trực tiếp nút **`Admin` / `Giáo viên` / `Học sinh`** trên thanh điều hướng góc phải (hoặc mở thẳng 3 URL bên dưới) |

> **Lưu ý cho chủ dự án:** Chỉ cần cấp quyền `admin` cho đúng 1 email Google trong mục `/dashboard/admin/users` là Editor có thể quay trọn vẹn cả 3 vai trò. Phiên đăng nhập tự giữ 7 ngày, nên đăng nhập 1 lần là quay xuyên suốt không cần đăng nhập lại.

---

## 2. Prompt Bàn Giao Cho Editor (Copy gửi trực tiếp cho Editor)

```text
Chào bạn, đây là brief & hướng dẫn truy cập để quay/dựng video giới thiệu nền tảng học tập và luyện thi FPREP (https://www.fprep.com.vn).

MỤC TIÊU VIDEO:
- Giới thiệu hệ thống FPREP chuyên nghiệp, hiện đại, phục vụ trọn vẹn cho 3 đối tượng: Học sinh luyện thi, Giáo viên quản lý & ra đề, và Quản trị viên vận hành hệ thống.
- Độ dài đề xuất: 60–90 giây (bản Highlight) hoặc 2–3 phút (bản giới thiệu chi tiết).

CÁCH TRUY CẬP ĐỂ QUAY ĐỦ 3 VAI TRÒ:
- Truy cập https://www.fprep.com.vn và đăng nhập Google bằng tài khoản Admin được cấp ở Mục 1 (chỉ cần đăng nhập 1 lần duy nhất).
- Sau khi vào hệ thống, bấm chuyển đổi giữa 3 nút [Admin] | [Giáo viên] | [Học sinh] ngay trên thanh menu phía trên để quay từng vai trò.

DANH SÁCH CẢNH CẦN QUAY (SHOT LIST):
1. Trang chủ & Đăng nhập (https://www.fprep.com.vn) — quay tổng quan giao diện ngoài và thao tác vào hệ thống.
2. Vai trò Học sinh (https://www.fprep.com.vn/dashboard/student):
   - Trang chủ học sinh: câu động lực, mục tiêu tổng điểm thi thử 3 môn và tên ngành/trường đại học.
   - Mục Môn học (/dashboard/student/subjects): thanh chọn môn (Toán, Văn, 2 môn tự chọn và các môn khác).
   - Mục Đề thi (/dashboard/student/exams): giao diện 10 thẻ danh mục lớn (Luyện theo chủ đề, KT Thường xuyên, KT Giữa kỳ/Cuối kỳ, Thi thử Tốt nghiệp, Kỳ thi V-SAT, ĐGNL/TSA, Lịch sử làm bài) -> bấm vào 1 mục để mở trang con dạng danh sách đề.
   - Trải nghiệm làm bài thi thực tế (/dashboard/student/exams/[id]):
     + Đề Thi thử / Giữa kỳ / Cuối kỳ: Phiếu trả lời tách rõ 3 phần (Trắc nghiệm, Đúng/Sai, Trả lời ngắn).
     + Đề Kỳ thi V-SAT: Giao diện 2 cột chuẩn (câu hỏi bên trái, phiếu trả lời/chọn đáp án bên phải), hiển thị dạng Đúng/Sai, Ghép cột (cột trái 1-4, cột phải A-F, ô chọn Ý 1–Ý 4), Trả lời ngắn.
   - Lớp học (/dashboard/student/classroom), Xếp hạng (/dashboard/student/leaderboard), Hỏi đáp (/dashboard/student/support).
3. Vai trò Giáo viên (https://www.fprep.com.vn/dashboard/teacher):
   - Trang chủ giáo viên & theo dõi tiến trình học sinh (/dashboard/teacher/students).
   - Ngân hàng đề (/dashboard/teacher/exams): bấm vào từng mục danh mục lớn để vào trang con, tạo/nhập đề bằng JSON, và tính năng Giáo viên xem thử hiển thị đề thi như một học sinh.
   - Học liệu (/dashboard/teacher/materials), Xếp hạng (/dashboard/teacher/leaderboard), Hỏi đáp (/dashboard/teacher/support).
4. Vai trò Quản trị viên (https://www.fprep.com.vn/dashboard/admin):
   - Tổng quan hệ thống (/dashboard/admin).
   - Quản lý người dùng & phân quyền (/dashboard/admin/users).
   - Thông báo hệ thống (/dashboard/admin/announcements) & Nhật ký hoạt động (/dashboard/admin/logs).

YÊU CẦU KỸ THUẬT & LƯU Ý:
- Quay màn hình sắc nét (tối thiểu 1080p, 60fps nếu có), ẩn thanh bookmark/tab thừa của trình duyệt, phóng to/thu nhỏ hợp lý (zoom 100% hoặc 110%).
- Di chuột mượt mà, dừng 1–2 giây ở các màn hình trọng tâm để người xem kịp đọc giao diện.
- KHÔNG xóa hoặc sửa dữ liệu đề thi/người dùng thật trong quá trình quay (nếu cần test tạo đề hoặc nộp bài thử, hãy báo lại hoặc dùng đề thử nghiệm).
- Che mờ (blur) email/thông tin nhạy cảm nếu không phải tài khoản demo công khai.
```

---

## 3. Cấu Trúc Kịch Bản Dựng Video Gợi Ý

| Thời lượng | Phân đoạn | Nội dung hình ảnh (Visual) | Thông điệp chính (Voiceover / Text on screen) |
| :--- | :--- | :--- | :--- |
| **0:00 – 0:10** | **Mở đầu (Hook)** | Trang chủ FPREP -> chuyển nhanh vào giao diện làm bài thi V-SAT 2 cột | *"Luyện thi THPT & V-SAT chuẩn cấu trúc thực tế ngay trên một nền tảng duy nhất."* |
| **0:10 – 0:35** | **Trải nghiệm Học sinh** | Trang chủ Học sinh (mục tiêu điểm & trường ĐH) -> Danh mục Đề thi -> Trang con danh sách đề -> Làm bài V-SAT (Đúng/Sai, Ghép cột, Trả lời ngắn) & Bảng xếp hạng | *"Học sinh đặt mục tiêu điểm số, luyện đề theo từng chuyên đề, thi thử chuẩn cấu trúc Bộ GD&ĐT và V-SAT."* |
| **0:35 – 0:55** | **Công cụ Giáo viên** | Dashboard Giáo viên -> Quản lý lớp học -> Ngân hàng đề (nhập đề JSON, xem thử đề như học sinh) -> Học liệu | *"Giáo viên dễ dàng quản lý lớp, theo dõi tiến độ, nhập đề nhanh bằng JSON và kiểm tra hiển thị đề tức thì."* |
| **0:55 – 1:10** | **Quản trị Admin** | Dashboard Admin -> Quản lý người dùng -> Thông báo & Nhật ký hệ thống | *"Hệ thống quản trị tập trung, phân quyền rõ ràng Học sinh – Giáo viên – Admin, vận hành minh bạch."* |
| **1:10 – 1:20** | **Kết thúc (CTA)** | Logo FPREP + URL `https://www.fprep.com.vn` | *"FPREP – Đồng hành bứt phá điểm số. Truy cập ngay fprep.com.vn."* |

---

## 4. Checklist Bàn Giao File Thành Phẩm Từ Editor

- [ ] Video bản ngang **16:9** (Full HD 1080p / 4K) dùng cho YouTube, Website, trình chiếu.
- [ ] (Nếu có thỏa thuận) Video bản dọc **9:16** (1080x1920) dùng cho TikTok, Reels, Shorts.
- [ ] Đã kiểm tra không dính thanh công cụ/tab cá nhân, không lộ mật khẩu hay email cá nhân.
- [ ] Xuất đầy đủ âm thanh (nhạc nền + voiceover/SFX) cân bằng, chữ trên màn hình rõ nét dễ đọc.
