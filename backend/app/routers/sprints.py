from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import analytics
from ..database import get_db
from ..models import Issue, Sprint
from ..schemas import BurndownOut, IssueOut, SprintOut, SprintStats

router = APIRouter(prefix="/api/sprints", tags=["sprints"])


@router.get("/{sprint_id}", response_model=SprintOut)
def get_sprint(sprint_id: int, db: Session = Depends(get_db)):
    sprint = db.get(Sprint, sprint_id)
    if sprint is None:
        raise HTTPException(404, "Sprint không tồn tại")
    return sprint


@router.get("/{sprint_id}/issues", response_model=list[IssueOut])
def sprint_issues(sprint_id: int, db: Session = Depends(get_db)):
    return (
        db.execute(
            select(Issue)
            .where(Issue.sprint_id == sprint_id)
            .order_by(Issue.status_category, Issue.key)
        )
        .scalars()
        .all()
    )


@router.get("/{sprint_id}/stats", response_model=SprintStats)
def sprint_stats(sprint_id: int, db: Session = Depends(get_db)):
    if db.get(Sprint, sprint_id) is None:
        raise HTTPException(404, "Sprint không tồn tại")
    return analytics.compute_sprint_stats(db, sprint_id)


@router.get("/{sprint_id}/burndown", response_model=BurndownOut)
def sprint_burndown(sprint_id: int, db: Session = Depends(get_db)):
    try:
        return analytics.compute_burndown(db, sprint_id)
    except ValueError as e:
        raise HTTPException(404, str(e))
