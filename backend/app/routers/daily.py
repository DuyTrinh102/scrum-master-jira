from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import daily_prefill as prefill_svc
from ..config import settings
from ..database import get_db
from ..models import DailyEntry, DailyMeeting, Sprint
from ..schemas import (
    DailyMeetingIn,
    DailyMeetingOut,
    DailyMeetingSummary,
    DailyMeetingUpdate,
    DailyPrefillOut,
)

router = APIRouter(prefix="/api/daily", tags=["daily"])


def _summary(m: DailyMeeting) -> DailyMeetingSummary:
    return DailyMeetingSummary(
        id=m.id,
        sprint_id=m.sprint_id,
        meeting_date=m.meeting_date,
        general_notes=m.general_notes,
        entry_count=len(m.entries),
    )


def _apply_entries(meeting: DailyMeeting, entries) -> None:
    meeting.entries.clear()
    for idx, e in enumerate(entries):
        meeting.entries.append(
            DailyEntry(
                member_name=e.member_name,
                yesterday=e.yesterday,
                today=e.today,
                blockers=e.blockers,
                position=e.position if e.position else idx,
            )
        )


@router.get("", response_model=list[DailyMeetingSummary])
def list_meetings(sprint_id: int = Query(...), db: Session = Depends(get_db)):
    meetings = (
        db.execute(
            select(DailyMeeting)
            .where(DailyMeeting.sprint_id == sprint_id)
            .order_by(DailyMeeting.meeting_date.desc())
        )
        .scalars()
        .all()
    )
    return [_summary(m) for m in meetings]


@router.get("/{meeting_id}", response_model=DailyMeetingOut)
def get_meeting(meeting_id: int, db: Session = Depends(get_db)):
    m = db.get(DailyMeeting, meeting_id)
    if m is None:
        raise HTTPException(404, "Buổi daily không tồn tại")
    return m


@router.post("", response_model=DailyMeetingOut)
def upsert_meeting(body: DailyMeetingIn, db: Session = Depends(get_db)):
    """Tạo mới hoặc cập nhật buổi daily theo (sprint_id, ngày)."""
    if db.get(Sprint, body.sprint_id) is None:
        raise HTTPException(404, "Sprint không tồn tại — hãy đồng bộ Jira trước.")

    meeting = db.execute(
        select(DailyMeeting).where(
            DailyMeeting.sprint_id == body.sprint_id,
            DailyMeeting.meeting_date == body.meeting_date,
        )
    ).scalar_one_or_none()

    if meeting is None:
        meeting = DailyMeeting(sprint_id=body.sprint_id, meeting_date=body.meeting_date)
        db.add(meeting)

    meeting.general_notes = body.general_notes
    _apply_entries(meeting, body.entries)
    db.commit()
    db.refresh(meeting)
    return meeting


@router.put("/{meeting_id}", response_model=DailyMeetingOut)
def update_meeting(meeting_id: int, body: DailyMeetingUpdate, db: Session = Depends(get_db)):
    m = db.get(DailyMeeting, meeting_id)
    if m is None:
        raise HTTPException(404, "Buổi daily không tồn tại")
    if body.general_notes is not None:
        m.general_notes = body.general_notes
    if body.entries is not None:
        _apply_entries(m, body.entries)
    db.commit()
    db.refresh(m)
    return m


@router.get("/prefill/{sprint_id}", response_model=DailyPrefillOut)
def daily_prefill(
    sprint_id: int,
    meeting_date: date = Query(default=None),
    db: Session = Depends(get_db),
):
    """Tự động tạo nội dung daily meeting từ Jira (JQL).

    - **Hôm qua**: issue được kéo sang trạng thái In Progress trong ngày hôm qua.
    - **Hôm nay**: issue được kéo sang In Progress kể từ sáng nay.
    - **Vướng mắc**: issue đang bị gắn cờ (flagged = Impediment).
    - Kết quả group theo assignee.
    """
    if not settings.jira_configured:
        raise HTTPException(400, "Chưa cấu hình Jira (JIRA_BASE_URL / JIRA_PAT trong .env).")
    from datetime import datetime, timezone

    target_date = meeting_date or datetime.now(timezone.utc).date()
    return prefill_svc.prefill_daily(db, sprint_id, target_date)


@router.delete("/{meeting_id}")
def delete_meeting(meeting_id: int, db: Session = Depends(get_db)):
    m = db.get(DailyMeeting, meeting_id)
    if m is None:
        raise HTTPException(404, "Buổi daily không tồn tại")
    db.delete(m)
    db.commit()
    return {"deleted": meeting_id}
