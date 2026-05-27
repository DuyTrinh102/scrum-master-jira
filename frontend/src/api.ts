import type {
  AppSettings,
  Board,
  Burndown,
  DailyMeeting,
  DailyMeetingSummary,
  DailyPrefillOut,
  Issue,
  Sprint,
  SprintStats,
  SyncResult,
  SyncStatus,
  Velocity,
} from "./types";

const BASE = import.meta.env.VITE_API_BASE ?? "";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  // sync
  syncStatus: () => req<SyncStatus>("/api/sync/status"),
  syncAll: () => req<SyncResult>("/api/sync", { method: "POST" }),
  syncSprint: (id: number) => req<SyncResult>(`/api/sync/sprint/${id}`, { method: "POST" }),

  // boards / sprints
  boards: () => req<Board[]>("/api/boards"),
  boardSprints: (id: number) => req<Sprint[]>(`/api/boards/${id}/sprints`),
  velocity: (boardId: number) => req<Velocity>(`/api/boards/${boardId}/velocity`),

  sprintIssues: (id: number) => req<Issue[]>(`/api/sprints/${id}/issues`),
  sprintStats: (id: number) => req<SprintStats>(`/api/sprints/${id}/stats`),
  burndown: (id: number) => req<Burndown>(`/api/sprints/${id}/burndown`),

  // daily
  meetings: (sprintId: number) =>
    req<DailyMeetingSummary[]>(`/api/daily?sprint_id=${sprintId}`),
  meeting: (id: number) => req<DailyMeeting>(`/api/daily/${id}`),
  saveMeeting: (body: {
    sprint_id: number;
    meeting_date: string;
    general_notes: string | null;
    entries: Array<{
      member_name: string;
      yesterday: string | null;
      today: string | null;
      blockers: string | null;
      position: number;
    }>;
  }) => req<DailyMeeting>("/api/daily", { method: "POST", body: JSON.stringify(body) }),
  deleteMeeting: (id: number) =>
    req<{ deleted: number }>(`/api/daily/${id}`, { method: "DELETE" }),

  dailyPrefill: (sprintId: number, date: string) =>
    req<DailyPrefillOut>(`/api/daily/prefill/${sprintId}?meeting_date=${date}`),

  // app settings
  getSettings: () => req<AppSettings>("/api/settings"),
  saveSettings: (body: AppSettings) =>
    req<AppSettings>("/api/settings", { method: "PUT", body: JSON.stringify(body) }),
};
