from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import sync as sync_service
from ..config import settings
from ..database import get_db
from ..jira_client import JiraClient, JiraError
from ..schemas import SyncResult

router = APIRouter(prefix="/api/sync", tags=["sync"])


@router.get("/status")
def sync_status():
    """Kiểm tra cấu hình & kết nối Jira."""
    if not settings.jira_configured:
        return {
            "configured": False,
            "connected": False,
            "base_url": settings.jira_base_url,
            "message": "Chưa cấu hình Jira. Hãy điền JIRA_BASE_URL và JIRA_PAT trong file .env.",
        }
    try:
        with JiraClient() as client:
            me = client.myself()
            sp_field = client.resolve_story_points_field()
        return {
            "configured": True,
            "connected": True,
            "base_url": settings.jira_base_url,
            "user": me.get("displayName") or me.get("name"),
            "story_points_field": sp_field,
            "message": "Kết nối Jira thành công.",
        }
    except JiraError as e:
        return {
            "configured": True,
            "connected": False,
            "base_url": settings.jira_base_url,
            "message": str(e),
        }


@router.post("", response_model=SyncResult)
def trigger_sync(db: Session = Depends(get_db)):
    if not settings.jira_configured:
        raise HTTPException(400, "Chưa cấu hình Jira (JIRA_BASE_URL / JIRA_PAT trong .env).")
    try:
        return sync_service.sync_all(db)
    except JiraError as e:
        raise HTTPException(502, str(e))


@router.post("/sprint/{sprint_id}", response_model=SyncResult)
def trigger_sync_sprint(sprint_id: int, db: Session = Depends(get_db)):
    if not settings.jira_configured:
        raise HTTPException(400, "Chưa cấu hình Jira (JIRA_BASE_URL / JIRA_PAT trong .env).")
    try:
        return sync_service.sync_sprint(db, sprint_id)
    except ValueError as e:
        raise HTTPException(404, str(e))
    except JiraError as e:
        raise HTTPException(502, str(e))
