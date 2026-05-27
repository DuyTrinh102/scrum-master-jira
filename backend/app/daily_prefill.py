"""Tự động tạo nội dung daily meeting từ Jira bằng JQL.

Logic ánh xạ:
  - Hôm qua  : issue kéo vào trạng thái "In Progress" trong ngày hôm qua
  - Hôm nay  : issue kéo vào trạng thái "In Progress" kể từ sáng nay
  - Vướng mắc: issue đang gắn cờ (flagged = Impediment)

Group theo assignee, mỗi người = một DailyPrefillMember.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from .jira_client import JiraClient, JiraError
from .models import AppSetting, Sprint
from .schemas import DailyPrefillMember, DailyPrefillOut, IssueBrief

_PREFILL_FIELDS = ["summary", "assignee", "status", "issuetype", "parent", "customfield_10301"]


def _get_setting(db: Session, key: str, default: str = "") -> str:
    row = db.get(AppSetting, key)
    return (row.value or default) if row else default


def _jira_date(d: date, time: str = "00:00") -> str:
    """Định dạng ngày cho JQL: YYYY/MM/DD HH:mm."""
    return d.strftime(f"%Y/%m/%d {time}")


def _brief(raw: dict, sp_field: str | None) -> IssueBrief:
    f = raw.get("fields", {})
    assignee = f.get("assignee") or {}
    parent = f.get("parent") or {}
    sp = f.get(sp_field) if sp_field else None
    return IssueBrief(
        key=raw.get("key", ""),
        summary=f.get("summary", ""),
        status=(f.get("status") or {}).get("name"),
        issue_type=(f.get("issuetype") or {}).get("name"),
        story_points=float(sp) if isinstance(sp, (int, float)) else None,
        parent_key=parent.get("key"),
        assignee_name=assignee.get("displayName"),
        assignee_key=assignee.get("name") or assignee.get("key") or assignee.get("accountId"),
    )


def _get_or_create_member(
    by_member: dict[str, DailyPrefillMember], raw: dict
) -> DailyPrefillMember:
    f = raw.get("fields", {})
    assignee = f.get("assignee") or {}
    name = assignee.get("displayName") or "Chưa gán"
    key = assignee.get("name") or assignee.get("key") or assignee.get("accountId") or "__unassigned__"
    if key not in by_member:
        by_member[key] = DailyPrefillMember(member_name=name, member_key=key)
    return by_member[key]


def prefill_daily(db: Session, sprint_id: int, prefill_date: date) -> DailyPrefillOut:
    """Gọi Jira bằng JQL, trả về dữ liệu đã group theo member."""
    sprint = db.get(Sprint, sprint_id)
    if sprint is None:
        return DailyPrefillOut(
            sprint_id=sprint_id,
            date=prefill_date,
            errors=[f"Sprint {sprint_id} không tồn tại trong DB."],
        )

    in_progress_status = _get_setting(db, "daily_inprogress_status", "In Progress")
    errors: list[str] = []

    yesterday = prefill_date - timedelta(days=1)
    y_start = _jira_date(yesterday)
    t_start = _jira_date(prefill_date)
    now_str = datetime.now(timezone.utc).strftime("%Y/%m/%d %H:%M")

    sprint_clause = f'sprint = {sprint_id}'
    jql_yesterday = (
        f'{sprint_clause} AND status changed to "{in_progress_status}" '
        f'after "{y_start}" before "{t_start}"'
    )
    jql_today = (
        f'{sprint_clause} AND status changed to "{in_progress_status}" '
        f'after "{t_start}" before "{now_str}"'
    )
    jql_blockers = f'{sprint_clause} AND flagged = Impediment'

    yesterday_raw: list[dict] = []
    today_raw: list[dict] = []
    blocker_raw: list[dict] = []
    sp_field: str | None = None

    try:
        with JiraClient() as client:
            sp_field = client.resolve_story_points_field()
            fields = _PREFILL_FIELDS[:]
            if sp_field and sp_field not in fields:
                fields.append(sp_field)

            try:
                yesterday_raw = client.search_issues(jql_yesterday, fields)
            except JiraError as e:
                errors.append(f"Truy vấn hôm qua thất bại: {e}")

            try:
                today_raw = client.search_issues(jql_today, fields)
            except JiraError as e:
                errors.append(f"Truy vấn hôm nay thất bại: {e}")

            try:
                blocker_raw = client.search_issues(jql_blockers, fields)
            except JiraError as e:
                try:
                    jql_b2 = f'{sprint_clause} AND labels = "impediment"'
                    blocker_raw = client.search_issues(jql_b2, fields)
                except JiraError:
                    errors.append(f"Truy vấn vướng mắc thất bại: {e}")

    except JiraError as e:
        return DailyPrefillOut(
            sprint_id=sprint_id,
            date=prefill_date,
            errors=[f"Không kết nối được Jira: {e}"],
        )

    by_member: dict[str, DailyPrefillMember] = {}

    for raw in yesterday_raw:
        member = _get_or_create_member(by_member, raw)
        member.yesterday_issues.append(_brief(raw, sp_field))

    for raw in today_raw:
        member = _get_or_create_member(by_member, raw)
        member.today_issues.append(_brief(raw, sp_field))

    for raw in blocker_raw:
        member = _get_or_create_member(by_member, raw)
        member.blocker_issues.append(_brief(raw, sp_field))

    members = sorted(by_member.values(), key=lambda m: m.member_name)
    return DailyPrefillOut(sprint_id=sprint_id, date=prefill_date, members=members, errors=errors)
