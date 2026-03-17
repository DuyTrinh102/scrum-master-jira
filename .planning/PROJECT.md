# Today4Tomorrow

## What This Is

Today4Tomorrow là một personal dashboard platform dành cho cá nhân và gia đình, giúp quản lý các thông tin hằng ngày tại một nơi duy nhất. Hệ thống được xây dựng theo kiến trúc miniapp — mỗi tính năng là một module độc lập có thể mở rộng thêm theo thời gian.

## Core Value

Tất cả thông tin cá nhân quan trọng hằng ngày — chi tiêu, thói quen, thần số học — đều có thể truy cập và quản lý từ một nơi duy nhất, trên mọi thiết bị.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Quản lý chi tiêu: ghi nhận thu/chi hằng ngày, phân loại, ngân sách tháng, báo cáo & phân tích xu hướng
- [ ] Theo dõi thói quen: check-in hàng ngày, streak liên tiếp, báo cáo tiến độ theo tuần/tháng, nhắc nhở
- [ ] Thần số học: lưu trữ các con số cá nhân, tính toán tự động từ ngày sinh, diễn giải & ý nghĩa từng con số
- [ ] Kiến trúc miniapp mở rộng: hệ thống cho phép thêm các module mới dễ dàng
- [ ] Hỗ trợ nhiều người dùng trong cùng gia đình

### Out of Scope

- Chat/nhắn tin real-time — không phải core value, độ phức tạp cao
- Mobile app native (iOS/Android) — web-first, responsive cho mobile đã đủ
- Tích hợp ngân hàng tự động — giai đoạn đầu nhập thủ công

## Context

- Người dùng hiện đang dùng nhiều app rời rạc, không customize được theo ý muốn
- Cần chạy online (cloud) để truy cập từ bất kỳ thiết bị nào
- Responsive đầy đủ: cả desktop lẫn mobile
- Nhiều người trong gia đình cùng dùng → cần hệ thống tài khoản/phân quyền

## Constraints

- **Platform**: Web app responsive — phải dùng được tốt trên cả mobile lẫn desktop
- **Data**: Cloud-hosted — dữ liệu phải được lưu trực tuyến, accessible mọi nơi
- **Architecture**: Miniapp pattern — mỗi tính năng là module độc lập, có thể thêm/bỏ mà không ảnh hưởng tổng thể
- **Users**: Multi-user gia đình — cần auth, mỗi người có dữ liệu riêng

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Kiến trúc miniapp | Cho phép mở rộng linh hoạt, thêm module mới không phá vỡ cái cũ | — Pending |
| Web-first responsive thay vì native app | Tiết kiệm chi phí phát triển, vẫn dùng được trên mobile | — Pending |
| Multi-user với auth | Gia đình nhiều người dùng chung, cần phân tách dữ liệu | — Pending |

---
*Last updated: 2026-03-18 after initialization*
