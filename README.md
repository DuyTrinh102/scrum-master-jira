# ScrumMaster

Core quản lý project tích hợp **Jira Server / Data Center**. Đồng bộ board Scrum, sprint và
issue từ Jira; tổ chức **daily meeting** hằng ngày; phân tích **burndown** theo từng ngày trong
sprint và **velocity** qua các sprint.

## Kiến trúc

| Thành phần | Công nghệ |
|-----------|-----------|
| Backend   | Python · FastAPI · SQLAlchemy 2 |
| Frontend  | React · TypeScript · Vite · Recharts |
| Database  | PostgreSQL |
| Jira       | REST Agile API (xác thực bằng Personal Access Token) |

```
backend/app
  config.py        # đọc .env
  database.py      # engine + session (PostgreSQL)
  models.py        # Board, Sprint, Issue, SprintSnapshot, DailyMeeting, DailyEntry
  jira_client.py   # client Jira Server/DC (PAT bearer)
  sync.py          # đồng bộ board/sprint/issue + ghi snapshot
  analytics.py     # burndown, velocity, sprint stats
  routers/         # boards, sprints, sync, daily
frontend/src
  store.tsx        # chọn board/sprint (lưu localStorage)
  api.ts           # gọi API
  pages/           # Dashboard, DailyMeeting, Burndown, Velocity, Settings
```

## Yêu cầu

- Python 3.12+, Node 18+, Docker (cho PostgreSQL)
- Một **Personal Access Token (PAT)** của Jira Server/Data Center

## Cài đặt

### 1. Khởi động PostgreSQL

> Cần Docker Desktop đang chạy.

```bash
docker compose up -d
```

(Hoặc dùng PostgreSQL có sẵn rồi sửa `DATABASE_URL` trong `.env`.)

### 2. Cấu hình `.env`

File `.env` đã được tạo sẵn ở thư mục gốc (copy từ `.env.example`). Mở và điền:

```env
JIRA_BASE_URL=https://jira.cong-ty-cua-ban.com
JIRA_PAT=<token-cua-ban>
```

**Lấy PAT trên Jira Server/DC:** đăng nhập Jira → ảnh đại diện → *Profile* →
*Personal Access Tokens* → *Create token*.

Nếu Jira nội bộ dùng chứng chỉ tự ký, đặt `JIRA_VERIFY_SSL=false`.

### 3. Chạy backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows (PowerShell/CMD)
# source .venv/bin/activate       # macOS/Linux
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

### 4. Chạy frontend

```bash
cd frontend
npm install
npm run dev
```

Mở http://localhost:5173

## Luồng sử dụng

1. Vào tab **Kết nối Jira** → kiểm tra trạng thái kết nối → bấm **Đồng bộ ngay**.
   Hệ thống kéo về toàn bộ board Scrum, sprint, và issue (của sprint *đang chạy* và *đã đóng*).
2. Chọn **Board** và **Sprint** ở thanh trên cùng (áp dụng cho mọi trang).
3. **Dashboard** — tổng quan story points, tiến độ, danh sách issue.
4. **Daily Meeting** — ghi nội dung standup theo từng thành viên (hôm qua / hôm nay / vướng mắc),
   lưu theo ngày, xem lại lịch sử.
5. **Burndown** — points còn lại theo từng ngày so với đường lý tưởng.
6. **Velocity** — points hoàn thành qua các sprint + velocity trung bình.

Nên đồng bộ lại mỗi ngày (nút **Đồng bộ ngay**) để cập nhật tiến độ và ghi snapshot burndown.

## Ghi chú về dữ liệu

- **Story Points**: hệ thống tự dò field "Story Points". Nếu Jira của bạn dùng field khác,
  đặt `JIRA_STORY_POINTS_FIELD=customfield_xxxxx` trong `.env`.
- **Burndown**: đường thực tế được dựng lại từ ngày issue chuyển sang *Done*
  (`resolutiondate`). Việc thêm/bớt issue giữa sprint (scope change) chưa được phản ánh ở
  phiên bản này. Mỗi lần đồng bộ cũng ghi một snapshot vào bảng `sprint_snapshots` để mở rộng
  sau này.
- **Velocity** chỉ tính trung bình trên các sprint đã đóng.

## Bảo mật

`.env` chứa PAT và đã nằm trong `.gitignore` — không commit lên git.
# scrum-master-jira
