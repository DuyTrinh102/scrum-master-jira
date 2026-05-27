from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import AppSetting
from ..schemas import AppSettingOut

router = APIRouter(prefix="/api/settings", tags=["settings"])

_DEFAULTS: dict[str, str] = {
    "sync_project_keys": "",
    "daily_inprogress_status": "In Progress",
}


def _load(db: Session) -> dict[str, str]:
    rows = db.query(AppSetting).all()
    result = dict(_DEFAULTS)
    for row in rows:
        if row.key in result:
            result[row.key] = row.value or ""
    return result


@router.get("", response_model=AppSettingOut)
def get_settings(db: Session = Depends(get_db)):
    data = _load(db)
    return AppSettingOut(**data)


@router.put("", response_model=AppSettingOut)
def update_settings(body: AppSettingOut, db: Session = Depends(get_db)):
    updates = {
        "sync_project_keys": body.sync_project_keys,
        "daily_inprogress_status": body.daily_inprogress_status,
    }
    for key, value in updates.items():
        row = db.get(AppSetting, key)
        if row is None:
            row = AppSetting(key=key)
            db.add(row)
        row.value = value
    db.commit()
    return AppSettingOut(**updates)
