import { useEffect, useState } from "react";
import { api } from "../api";
import { useSelection } from "../store";
import type { Issue, SprintStats } from "../types";

const catLabel: Record<string, string> = {
  new: "To Do",
  indeterminate: "In Progress",
  done: "Done",
};

const catClass: Record<string, string> = {
  new: "todo",
  indeterminate: "indeterminate",
  done: "done",
};

export default function Dashboard() {
  const { currentSprint, sprintId, reloadSprints } = useSelection();
  const [stats, setStats] = useState<SprintStats | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!sprintId) return;
    setLoading(true);
    setError(null);
    try {
      const [s, i] = await Promise.all([api.sprintStats(sprintId), api.sprintIssues(sprintId)]);
      setStats(s);
      setIssues(i);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprintId]);

  const syncSprint = async () => {
    if (!sprintId) return;
    setSyncing(true);
    try {
      await api.syncSprint(sprintId);
      await reloadSprints();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  if (!sprintId) {
    return (
      <div className="empty">
        Chưa chọn sprint. Vào <b>Kết nối Jira</b> để đồng bộ dữ liệu, rồi chọn board &amp; sprint ở
        thanh trên.
      </div>
    );
  }

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 className="page-title">{currentSprint?.name ?? "Sprint"}</h1>
          <p className="page-sub">
            {currentSprint?.goal ? currentSprint.goal : "Không có mục tiêu sprint"}
          </p>
        </div>
        <button className="ghost small" onClick={syncSprint} disabled={syncing}>
          {syncing ? "Đang đồng bộ…" : "Đồng bộ sprint này"}
        </button>
      </div>

      {error && <div className="banner error">{error}</div>}

      <div className="grid cols-4" style={{ marginBottom: 20 }}>
        <div className="card stat">
          <span className="num">{stats?.total_points ?? "—"}</span>
          <span className="lbl">Tổng story points</span>
        </div>
        <div className="card stat">
          <span className="num" style={{ color: "var(--green)" }}>
            {stats?.done_points ?? "—"}
          </span>
          <span className="lbl">Points đã hoàn thành</span>
        </div>
        <div className="card stat">
          <span className="num" style={{ color: "var(--amber)" }}>
            {stats?.remaining_points ?? "—"}
          </span>
          <span className="lbl">Points còn lại</span>
        </div>
        <div className="card stat">
          <span className="num">{stats ? `${stats.completion_pct}%` : "—"}</span>
          <span className="lbl">
            Tiến độ ({stats?.done_issues ?? 0}/{stats?.total_issues ?? 0} issue)
          </span>
        </div>
      </div>

      <div className="card">
        <h3>Danh sách issue ({issues.length})</h3>
        {loading ? (
          <p className="muted">Đang tải…</p>
        ) : issues.length === 0 ? (
          <p className="muted">Sprint chưa có issue nào được đồng bộ.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Key</th>
                <th>Tiêu đề</th>
                <th>Loại</th>
                <th>Trạng thái</th>
                <th>Người nhận</th>
                <th style={{ textAlign: "right" }}>Points</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((it) => (
                <tr key={it.id}>
                  <td>{it.key}</td>
                  <td>{it.summary}</td>
                  <td className="muted">{it.issue_type}</td>
                  <td>
                    <span className={"badge " + (catClass[it.status_category ?? ""] ?? "todo")}>
                      {it.status ?? catLabel[it.status_category ?? ""] ?? "—"}
                    </span>
                  </td>
                  <td className="muted">{it.assignee ?? "—"}</td>
                  <td style={{ textAlign: "right" }}>{it.story_points ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
