from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Board(Base):
    __tablename__ = "boards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)  # Jira board id
    name: Mapped[str] = mapped_column(String(255))
    type: Mapped[str] = mapped_column(String(50), default="scrum")
    project_key: Mapped[str | None] = mapped_column(String(100), nullable=True)
    project_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    sprints: Mapped[list[Sprint]] = relationship(
        back_populates="board", cascade="all, delete-orphan"
    )


class Sprint(Base):
    __tablename__ = "sprints"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)  # Jira sprint id
    board_id: Mapped[int] = mapped_column(ForeignKey("boards.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(255))
    state: Mapped[str] = mapped_column(String(20), default="future")  # active/closed/future
    goal: Mapped[str | None] = mapped_column(Text, nullable=True)
    start_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    end_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    complete_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    board: Mapped[Board] = relationship(back_populates="sprints")
    issues: Mapped[list[Issue]] = relationship(back_populates="sprint")
    snapshots: Mapped[list[SprintSnapshot]] = relationship(
        back_populates="sprint", cascade="all, delete-orphan"
    )
    meetings: Mapped[list[DailyMeeting]] = relationship(
        back_populates="sprint", cascade="all, delete-orphan"
    )


class Issue(Base):
    __tablename__ = "issues"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)  # Jira numeric issue id
    key: Mapped[str] = mapped_column(String(50), index=True)
    sprint_id: Mapped[int | None] = mapped_column(
        ForeignKey("sprints.id", ondelete="SET NULL"), nullable=True
    )
    board_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    summary: Mapped[str] = mapped_column(Text, default="")
    issue_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    status: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status_category: Mapped[str | None] = mapped_column(String(50), nullable=True)  # new/indeterminate/done
    assignee: Mapped[str | None] = mapped_column(String(255), nullable=True)
    assignee_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    story_points: Mapped[float | None] = mapped_column(Float, nullable=True)
    jira_created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    jira_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    sprint: Mapped[Sprint | None] = relationship(back_populates="issues")

    @property
    def is_done(self) -> bool:
        return self.status_category == "done"


class SprintSnapshot(Base):
    """Ảnh chụp khối lượng còn lại của sprint theo ngày — dùng vẽ burndown."""

    __tablename__ = "sprint_snapshots"
    __table_args__ = (UniqueConstraint("sprint_id", "snapshot_date", name="uq_snapshot_sprint_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sprint_id: Mapped[int] = mapped_column(ForeignKey("sprints.id", ondelete="CASCADE"))
    snapshot_date: Mapped[date] = mapped_column(Date)
    total_points: Mapped[float] = mapped_column(Float, default=0.0)
    remaining_points: Mapped[float] = mapped_column(Float, default=0.0)
    completed_points: Mapped[float] = mapped_column(Float, default=0.0)
    total_issues: Mapped[int] = mapped_column(Integer, default=0)
    remaining_issues: Mapped[int] = mapped_column(Integer, default=0)
    completed_issues: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    sprint: Mapped[Sprint] = relationship(back_populates="snapshots")


class DailyMeeting(Base):
    __tablename__ = "daily_meetings"
    __table_args__ = (UniqueConstraint("sprint_id", "meeting_date", name="uq_meeting_sprint_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sprint_id: Mapped[int] = mapped_column(ForeignKey("sprints.id", ondelete="CASCADE"))
    meeting_date: Mapped[date] = mapped_column(Date)
    general_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    sprint: Mapped[Sprint] = relationship(back_populates="meetings")
    entries: Mapped[list[DailyEntry]] = relationship(
        back_populates="meeting", cascade="all, delete-orphan", order_by="DailyEntry.position"
    )


class DailyEntry(Base):
    """Phần báo cáo của từng thành viên trong một buổi daily."""

    __tablename__ = "daily_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    meeting_id: Mapped[int] = mapped_column(ForeignKey("daily_meetings.id", ondelete="CASCADE"))
    member_name: Mapped[str] = mapped_column(String(255))
    yesterday: Mapped[str | None] = mapped_column(Text, nullable=True)
    today: Mapped[str | None] = mapped_column(Text, nullable=True)
    blockers: Mapped[str | None] = mapped_column(Text, nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0)

    meeting: Mapped[DailyMeeting] = relationship(back_populates="entries")


class AppSetting(Base):
    """Cấu hình ứng dụng lưu trong DB (không cần restart khi thay đổi)."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[str | None] = mapped_column(Text, nullable=True)
