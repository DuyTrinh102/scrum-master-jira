export interface Board {
  id: number;
  name: string;
  type: string;
  project_key: string | null;
  project_name: string | null;
  synced_at: string | null;
}

export interface Sprint {
  id: number;
  board_id: number;
  name: string;
  state: string;
  goal: string | null;
  start_date: string | null;
  end_date: string | null;
  complete_date: string | null;
}

export interface Issue {
  id: number;
  key: string;
  sprint_id: number | null;
  summary: string;
  issue_type: string | null;
  status: string | null;
  status_category: string | null;
  assignee: string | null;
  story_points: number | null;
  jira_updated_at: string | null;
  resolved_at: string | null;
}

export interface SprintStats {
  sprint_id: number;
  total_issues: number;
  done_issues: number;
  total_points: number;
  done_points: number;
  remaining_points: number;
  completion_pct: number;
}

export interface SyncResult {
  boards: number;
  sprints: number;
  issues: number;
  snapshots: number;
  message: string;
}

export interface SyncStatus {
  configured: boolean;
  connected: boolean;
  base_url: string;
  user?: string;
  story_points_field?: string | null;
  message: string;
}

export interface BurndownPoint {
  day: string;
  remaining_points: number | null;
  ideal_points: number | null;
}

export interface Burndown {
  sprint_id: number;
  sprint_name: string;
  start_date: string | null;
  end_date: string | null;
  total_points: number;
  points: BurndownPoint[];
}

export interface VelocityItem {
  sprint_id: number;
  sprint_name: string;
  committed_points: number;
  completed_points: number;
  state: string;
  end_date: string | null;
}

export interface Velocity {
  board_id: number;
  average_velocity: number;
  sprints: VelocityItem[];
}

export interface DailyEntry {
  id?: number;
  member_name: string;
  yesterday: string | null;
  today: string | null;
  blockers: string | null;
  position: number;
}

export interface DailyMeeting {
  id: number;
  sprint_id: number;
  meeting_date: string;
  general_notes: string | null;
  created_at: string;
  updated_at: string;
  entries: DailyEntry[];
}

export interface DailyMeetingSummary {
  id: number;
  sprint_id: number;
  meeting_date: string;
  general_notes: string | null;
  entry_count: number;
}

export interface IssueBrief {
  key: string;
  summary: string;
  status: string | null;
  issue_type: string | null;
  story_points: number | null;
  parent_key: string | null;
  assignee_name: string | null;
}

export interface DailyPrefillMember {
  member_name: string;
  member_key: string | null;
  yesterday_issues: IssueBrief[];
  today_issues: IssueBrief[];
  blocker_issues: IssueBrief[];
}

export interface DailyPrefillOut {
  sprint_id: number;
  date: string;
  members: DailyPrefillMember[];
  errors: string[];
}

export interface AppSettings {
  sync_project_keys: string;
  daily_inprogress_status: string;
}
