# ScrumMaster

## What This Is

ScrumMaster là một core quản lý project tích hợp Jira Server/Data Center, dành cho Scrum Master
quản lý công việc của team. Hệ thống đồng bộ dữ liệu board Scrum đang chạy từ Jira, cung cấp
trang daily meeting hằng ngày, và phân tích tốc độ (velocity) cùng xu hướng burndown theo từng
ngày trong sprint.

## Core Value

Toàn bộ thông tin vận hành sprint — issue, tiến độ, daily standup, burndown, velocity — tập trung
ở một nơi, lấy dữ liệu trực tiếp từ Jira qua REST API chính thức.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [x] Kết nối Jira Server/DC bằng Personal Access Token, kiểm tra trạng thái kết nối
- [x] Đồng bộ board Scrum, sprint, issue (story points, trạng thái, người nhận)
- [x] Trang daily meeting: ghi/lưu nội dung standup theo thành viên & theo ngày, xem lịch sử
- [x] Burndown theo từng ngày trong sprint (thực tế vs lý tưởng)
- [x] Velocity qua các sprint + velocity trung bình
- [ ] Tái dựng burndown phản ánh scope change giữa sprint (qua changelog)
- [ ] Xác thực người dùng / phân quyền nhiều team

### Out of Scope

- Ghi ngược dữ liệu lên Jira (chỉ đọc ở phiên bản này)
- Hỗ trợ Jira Cloud OAuth (hiện chỉ Server/DC + PAT)

## Constraints

- **Backend**: Python · FastAPI · SQLAlchemy
- **Frontend**: React · TypeScript · Vite · Recharts
- **Data**: PostgreSQL (chạy qua Docker), sẵn sàng deploy cloud
- **Jira**: Server/Data Center, REST Agile API, xác thực PAT (bearer)
- **Bảo mật**: PAT lưu trong `.env`, không commit

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Dùng REST Agile API thay vì cào HTML | Ổn định, đúng dữ liệu sprint, không vi phạm điều khoản | Đã áp dụng |
| FastAPI + React tách biệt | Backend xử lý đồng bộ/phân tích, frontend dashboard giàu biểu đồ | Đã áp dụng |
| Burndown dựng từ resolutiondate | Cho dữ liệu thực tế ngay với sprint đang chạy, không cần chờ snapshot tích lũy | Đã áp dụng (v1, chưa tính scope change) |
| Ghi snapshot mỗi lần sync | Làm nền cho burndown chính xác hơn về sau | Đã áp dụng |

---
*Last updated: 2026-05-27 — chuyển hướng dự án sang ScrumMaster (Jira integration)*
