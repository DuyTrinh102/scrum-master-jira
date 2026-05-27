from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .jira_client import JiraClient, parse_jira_datetime
from .models import AppSetting, Board, Issue, Sprint, SprintSnapshot
from .schemas import SyncResult

# Trạng thái sprint mà ta sẽ kéo issue về (burndown cần active, velocity cần closed)
ISSUE_SYNC_STATES = {"active", "closed"}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _upsert_board(db: Session, raw: dict) -> Board:
    bid = int(raw["id"])
    board = db.get(Board, bid)
    if board is None:
        board = Board(id=bid)
        db.add(board)
    board.name = raw.get("name", board.name or "")
    board.type = raw.get("type", board.type or "scrum")
    loc = raw.get("location") or {}
    board.project_key = loc.get("projectKey") or board.project_key
    board.project_name = loc.get("projectName") or loc.get("name") or board.project_name
    board.synced_at = _now()
    return board


def _upsert_sprint(db: Session, raw: dict, board_id: int) -> Sprint:
    sid = int(raw["id"])
    sprint = db.get(Sprint, sid)
    if sprint is None:
        sprint = Sprint(id=sid)
        db.add(sprint)
    sprint.board_id = board_id
    sprint.name = raw.get("name", sprint.name or "")
    sprint.state = raw.get("state", sprint.state or "future")
    sprint.goal = raw.get("goal")
    sprint.start_date = parse_jira_datetime(raw.get("startDate"))
    sprint.end_date = parse_jira_datetime(raw.get("endDate"))
    sprint.complete_date = parse_jira_datetime(raw.get("completeDate"))
    return sprint


def _upsert_issue(db: Session, raw: dict, sprint_id: int, board_id: int, sp_field: str | None) -> Issue:
    iid = int(raw["id"])
    fields = raw.get("fields", {})
    issue = db.get(Issue, iid)
    if issue is None:
        issue = Issue(id=iid)
        db.add(issue)
    issue.key = raw.get("key", issue.key or "")
    issue.sprint_id = sprint_id
    issue.board_id = board_id
    issue.summary = fields.get("summary") or ""

    itype = fields.get("issuetype") or {}
    issue.issue_type = itype.get("name")

    status = fields.get("status") or {}
    issue.status = status.get("name")
    issue.status_category = (status.get("statusCategory") or {}).get("key")

    assignee = fields.get("assignee") or {}
    issue.assignee = assignee.get("displayName")
    issue.assignee_key = assignee.get("name") or assignee.get("key") or assignee.get("accountId")

    if sp_field:
        sp = fields.get(sp_field)
        issue.story_points = float(sp) if isinstance(sp, (int, float)) else None

    issue.jira_created_at = parse_jira_datetime(fields.get("created"))
    issue.jira_updated_at = parse_jira_datetime(fields.get("updated"))
    issue.resolved_at = parse_jira_datetime(fields.get("resolutiondate"))
    issue.synced_at = _now()
    return issue


def _record_snapshot(db: Session, sprint_id: int, issues: list[Issue]) -> None:
    """Ghi ảnh chụp khối lượng còn lại của sprint cho ngày hôm nay."""
    total_points = sum(i.story_points or 0.0 for i in issues)
    done_points = sum((i.story_points or 0.0) for i in issues if i.status_category == "done")
    total_issues = len(issues)
    done_issues = sum(1 for i in issues if i.status_category == "done")
    today = _now().date()

    snap = db.execute(
        select(SprintSnapshot).where(
            SprintSnapshot.sprint_id == sprint_id,
            SprintSnapshot.snapshot_date == today,
        )
    ).scalar_one_or_none()
    if snap is None:
        snap = SprintSnapshot(sprint_id=sprint_id, snapshot_date=today)
        db.add(snap)
    snap.total_points = total_points
    snap.completed_points = done_points
    snap.remaining_points = total_points - done_points
    snap.total_issues = total_issues
    snap.completed_issues = done_issues
    snap.remaining_issues = total_issues - done_issues


def _get_project_filter(db: Session) -> set[str]:
    """Trả về tập project keys được cấu hình để sync (rỗng = sync tất cả)."""
    row = db.get(AppSetting, "sync_project_keys")
    if not row or not row.value:
        return set()
    return {k.strip().upper() for k in row.value.split(",") if k.strip()}


def sync_all(db: Session, client: JiraClient | None = None) -> SyncResult:
    """Đồng bộ board scrum, sprint và issue. Lọc theo sync_project_keys nếu được cấu hình."""
    owns_client = client is None
    client = client or JiraClient()
    result = SyncResult()
    project_filter = _get_project_filter(db)

    try:
        sp_field = client.resolve_story_points_field()

        boards = client.get_boards(board_type="scrum")
        for raw_board in boards:
            # Lọc theo project keys trước khi upsert để không ghi dữ liệu thừa
            if project_filter:
                loc = raw_board.get("location") or {}
                raw_pk = (loc.get("projectKey") or "").upper()
                if raw_pk not in project_filter:
                    continue
            board = _upsert_board(db, raw_board)
            result.boards += 1
            db.flush()

            sprints = client.get_sprints(board.id)
            for raw_sprint in sprints:
                sprint = _upsert_sprint(db, raw_sprint, board.id)
                result.sprints += 1
                db.flush()

                if sprint.state in ISSUE_SYNC_STATES:
                    raw_issues = client.get_sprint_issues(sprint.id)
                    issues: list[Issue] = []
                    for ri in raw_issues:
                        issues.append(_upsert_issue(db, ri, sprint.id, board.id, sp_field))
                    result.issues += len(issues)
                    db.flush()
                    _record_snapshot(db, sprint.id, issues)
                    result.snapshots += 1

        db.commit()
        result.message = "Đồng bộ thành công."
    except Exception:
        db.rollback()
        raise
    finally:
        if owns_client:
            client.close()
    return result


def sync_sprint(db: Session, sprint_id: int, client: JiraClient | None = None) -> SyncResult:
    """Đồng bộ lại issue của một sprint cụ thể."""
    owns_client = client is None
    client = client or JiraClient()
    result = SyncResult()
    try:
        sprint = db.get(Sprint, sprint_id)
        if sprint is None:
            raise ValueError(f"Sprint {sprint_id} chưa có trong DB, hãy đồng bộ toàn bộ trước.")
        sp_field = client.resolve_story_points_field()
        raw_issues = client.get_sprint_issues(sprint_id)
        issues: list[Issue] = []
        for ri in raw_issues:
            issues.append(_upsert_issue(db, ri, sprint_id, sprint.board_id, sp_field))
        result.issues = len(issues)
        db.flush()
        _record_snapshot(db, sprint_id, issues)
        result.snapshots = 1
        db.commit()
        result.message = f"Đồng bộ sprint {sprint_id} thành công."
    except Exception:
        db.rollback()
        raise
    finally:
        if owns_client:
            client.close()
    return result
