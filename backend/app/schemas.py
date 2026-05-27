from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ----- Board / Sprint / Issue -----
class BoardOut(ORMModel):
    id: int
    name: str
    type: str
    project_key: str | None = None
    project_name: str | None = None
    synced_at: datetime | None = None


class SprintOut(ORMModel):
    id: int
    board_id: int
    name: str
    state: str
    goal: str | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    complete_date: datetime | None = None


class IssueOut(ORMModel):
    id: int
    key: str
    sprint_id: int | None = None
    summary: str
    issue_type: str | None = None
    status: str | None = None
    status_category: str | None = None
    assignee: str | None = None
    story_points: float | None = None
    jira_updated_at: datetime | None = None
    resolved_at: datetime | None = None


class SprintStats(BaseModel):
    sprint_id: int
    total_issues: int
    done_issues: int
    total_points: float
    done_points: float
    remaining_points: float
    completion_pct: float


# ----- Sync -----
class SyncResult(BaseModel):
    boards: int = 0
    sprints: int = 0
    issues: int = 0
    snapshots: int = 0
    message: str = ""


# ----- Analytics -----
class BurndownPoint(BaseModel):
    day: date
    remaining_points: float | None = None  # actual; None cho ngày tương lai
    ideal_points: float | None = None


class BurndownOut(BaseModel):
    sprint_id: int
    sprint_name: str
    start_date: datetime | None = None
    end_date: datetime | None = None
    total_points: float
    points: list[BurndownPoint]


class VelocityItem(BaseModel):
    sprint_id: int
    sprint_name: str
    committed_points: float
    completed_points: float
    state: str
    end_date: datetime | None = None


class VelocityOut(BaseModel):
    board_id: int
    average_velocity: float
    sprints: list[VelocityItem]


# ----- Daily meeting -----
class DailyEntryIn(BaseModel):
    member_name: str
    yesterday: str | None = None
    today: str | None = None
    blockers: str | None = None
    position: int = 0


class DailyEntryOut(ORMModel):
    id: int
    member_name: str
    yesterday: str | None = None
    today: str | None = None
    blockers: str | None = None
    position: int


class DailyMeetingIn(BaseModel):
    sprint_id: int
    meeting_date: date
    general_notes: str | None = None
    entries: list[DailyEntryIn] = []


class DailyMeetingUpdate(BaseModel):
    general_notes: str | None = None
    entries: list[DailyEntryIn] | None = None


class DailyMeetingOut(ORMModel):
    id: int
    sprint_id: int
    meeting_date: date
    general_notes: str | None = None
    created_at: datetime
    updated_at: datetime
    entries: list[DailyEntryOut] = []


class DailyMeetingSummary(ORMModel):
    id: int
    sprint_id: int
    meeting_date: date
    general_notes: str | None = None
    entry_count: int = 0


# ----- Daily prefill (auto từ Jira) -----
class IssueBrief(BaseModel):
    key: str
    summary: str
    status: str | None = None
    issue_type: str | None = None
    story_points: float | None = None
    parent_key: str | None = None
    assignee_name: str | None = None
    assignee_key: str | None = None


class DailyPrefillMember(BaseModel):
    member_name: str
    member_key: str | None = None
    yesterday_issues: list[IssueBrief] = []
    today_issues: list[IssueBrief] = []
    blocker_issues: list[IssueBrief] = []


class DailyPrefillOut(BaseModel):
    sprint_id: int
    date: date
    members: list[DailyPrefillMember] = []
    errors: list[str] = []


# ----- App settings -----
class AppSettingOut(BaseModel):
    sync_project_keys: str = ""
    daily_inprogress_status: str = "In Progress"
