from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Issue, Sprint
from .schemas import (
    BurndownOut,
    BurndownPoint,
    SprintStats,
    VelocityItem,
    VelocityOut,
)


def _today() -> date:
    return datetime.now(timezone.utc).date()


def _sprint_issues(db: Session, sprint_id: int) -> list[Issue]:
    return list(
        db.execute(select(Issue).where(Issue.sprint_id == sprint_id)).scalars().all()
    )


def _burn_date(issue: Issue) -> date | None:
    """Ngày mà story points của issue được 'đốt' (chuyển sang Done)."""
    if issue.status_category != "done":
        return None
    if issue.resolved_at:
        return issue.resolved_at.date()
    if issue.jira_updated_at:  # fallback khi workflow không set resolutiondate
        return issue.jira_updated_at.date()
    return None


def compute_sprint_stats(db: Session, sprint_id: int) -> SprintStats:
    issues = _sprint_issues(db, sprint_id)
    total_points = sum(i.story_points or 0.0 for i in issues)
    done_points = sum((i.story_points or 0.0) for i in issues if i.status_category == "done")
    done_issues = sum(1 for i in issues if i.status_category == "done")
    completion = (done_points / total_points * 100.0) if total_points else 0.0
    return SprintStats(
        sprint_id=sprint_id,
        total_issues=len(issues),
        done_issues=done_issues,
        total_points=round(total_points, 2),
        done_points=round(done_points, 2),
        remaining_points=round(total_points - done_points, 2),
        completion_pct=round(completion, 1),
    )


def compute_burndown(db: Session, sprint_id: int) -> BurndownOut:
    sprint = db.get(Sprint, sprint_id)
    if sprint is None:
        raise ValueError(f"Sprint {sprint_id} không tồn tại.")

    issues = _sprint_issues(db, sprint_id)
    total_points = sum(i.story_points or 0.0 for i in issues)

    start_dt = sprint.start_date
    end_dt = sprint.end_date
    points: list[BurndownPoint] = []

    if start_dt and end_dt:
        start = start_dt.date()
        end = end_dt.date()
        if end < start:
            end = start

        # Mốc cuối có dữ liệu thực tế
        if sprint.state == "closed":
            last_actual = (sprint.complete_date or end_dt).date()
        else:
            last_actual = min(end, _today())

        # Tổng points đã đốt tính tới từng ngày
        burn_by_day: dict[date, float] = {}
        for i in issues:
            bd = _burn_date(i)
            if bd is not None:
                burn_by_day[bd] = burn_by_day.get(bd, 0.0) + (i.story_points or 0.0)

        total_days = (end - start).days or 1
        cumulative_burned = 0.0
        d = start
        idx = 0
        while d <= end:
            cumulative_burned += burn_by_day.get(d, 0.0)
            ideal = round(total_points * (1 - idx / total_days), 2)
            remaining = None
            if d <= last_actual:
                remaining = round(total_points - cumulative_burned, 2)
            points.append(
                BurndownPoint(day=d, remaining_points=remaining, ideal_points=max(ideal, 0.0))
            )
            d += timedelta(days=1)
            idx += 1

    return BurndownOut(
        sprint_id=sprint.id,
        sprint_name=sprint.name,
        start_date=sprint.start_date,
        end_date=sprint.end_date,
        total_points=round(total_points, 2),
        points=points,
    )


def compute_velocity(db: Session, board_id: int, limit: int = 12) -> VelocityOut:
    sprints = list(
        db.execute(
            select(Sprint).where(Sprint.board_id == board_id)
        ).scalars().all()
    )

    def sort_key(s: Sprint):
        return s.complete_date or s.end_date or s.start_date or datetime.min.replace(
            tzinfo=timezone.utc
        )

    sprints.sort(key=sort_key)

    items: list[VelocityItem] = []
    for s in sprints:
        if s.state == "future":
            continue
        issues = _sprint_issues(db, s.id)
        committed = sum(i.story_points or 0.0 for i in issues)
        completed = sum((i.story_points or 0.0) for i in issues if i.status_category == "done")
        items.append(
            VelocityItem(
                sprint_id=s.id,
                sprint_name=s.name,
                committed_points=round(committed, 2),
                completed_points=round(completed, 2),
                state=s.state,
                end_date=s.end_date,
            )
        )

    items = items[-limit:]
    closed = [it for it in items if it.state == "closed"]
    avg = round(sum(it.completed_points for it in closed) / len(closed), 2) if closed else 0.0

    return VelocityOut(board_id=board_id, average_velocity=avg, sprints=items)
