from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import analytics
from ..database import get_db
from ..models import Board, Sprint
from ..schemas import BoardOut, SprintOut, VelocityOut

router = APIRouter(prefix="/api/boards", tags=["boards"])


@router.get("", response_model=list[BoardOut])
def list_boards(db: Session = Depends(get_db)):
    return db.execute(select(Board).order_by(Board.name)).scalars().all()


@router.get("/{board_id}/sprints", response_model=list[SprintOut])
def board_sprints(board_id: int, db: Session = Depends(get_db)):
    return (
        db.execute(
            select(Sprint)
            .where(Sprint.board_id == board_id)
            .order_by(Sprint.start_date.desc().nullslast(), Sprint.id.desc())
        )
        .scalars()
        .all()
    )


@router.get("/{board_id}/velocity", response_model=VelocityOut)
def board_velocity(board_id: int, db: Session = Depends(get_db)):
    return analytics.compute_velocity(db, board_id)
