import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useSelection } from "../store";
import type { DailyEntry, DailyMeetingSummary, DailyPrefillMember, Issue } from "../types";

// ─── helpers ───────────────────────────────────────────────────────────────

function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function blankEntry(name = ""): DailyEntry {
  return { member_name: name, yesterday: "", today: "", blockers: "", position: 0 };
}

function fmtIssue(issue: Issue): string {
  const pts = issue.story_points != null ? ` (${issue.story_points}pts)` : "";
  return `${issue.key}: ${issue.summary}${pts}`;
}

function formatIssueList(issues: DailyPrefillMember["yesterday_issues"]): string {
  if (!issues.length) return "";
  return issues
    .map((iss) => {
      const pts = iss.story_points != null ? ` (${iss.story_points}pts)` : "";
      const parent = iss.parent_key ? ` [${iss.parent_key}]` : "";
      return `${iss.key}${parent}: ${iss.summary}${pts}`;
    })
    .join("\n");
}

function prefillMemberToEntry(m: DailyPrefillMember, idx: number): DailyEntry {
  return {
    member_name: m.member_name,
    yesterday: formatIssueList(m.yesterday_issues),
    today: formatIssueList(m.today_issues),
    blockers: formatIssueList(m.blocker_issues),
    position: idx,
  };
}

function statusBadgeStyle(cat: string | null): React.CSSProperties {
  const c = (cat ?? "").toLowerCase();
  if (c === "done")
    return { background: "rgba(46,160,67,.18)", color: "var(--green)", border: "1px solid rgba(46,160,67,.3)" };
  if (c === "in progress")
    return { background: "rgba(76,141,255,.18)", color: "var(--accent)", border: "1px solid rgba(76,141,255,.3)" };
  return { background: "#30363d", color: "var(--muted)", border: "1px solid var(--border)" };
}

function statusLabel(cat: string | null, status: string | null): string {
  return status || cat || "?";
}

// ─── types ─────────────────────────────────────────────────────────────────

type Field = "yesterday" | "today" | "blockers";
type RightPanel = "history" | "picker";

// ─── component ─────────────────────────────────────────────────────────────

export default function DailyMeeting() {
  const { sprintId, currentSprint } = useSelection();

  // form state
  const [date, setDate] = useState<string>(todayLocal());
  const [entries, setEntries] = useState<DailyEntry[]>([blankEntry()]);
  const [notes, setNotes] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // history
  const [meetings, setMeetings] = useState<DailyMeetingSummary[]>([]);

  // jira auto-fill
  const [prefilling, setPrefilling] = useState(false);
  const [prefillErrors, setPrefillErrors] = useState<string[]>([]);

  // issue picker
  const [sprintIssues, setSprintIssues] = useState<Issue[]>([]);
  const [loadingIssues, setLoadingIssues] = useState(false);
  const [rightPanel, setRightPanel] = useState<RightPanel>("history");
  const [groupByMember, setGroupByMember] = useState(true);
  const [dragTarget, setDragTarget] = useState<{ idx: number; field: Field } | null>(null);

  // ── issue groups ──────────────────────────────────────────────────────────
  const issueGroups = useMemo(() => {
    if (!groupByMember) {
      return [{ key: "__all__", name: "Tất cả issue", issues: sprintIssues }];
    }
    const map = new Map<string, { name: string; issues: Issue[] }>();
    for (const iss of sprintIssues) {
      const k = iss.assignee ?? "__unassigned__";
      const n = iss.assignee ?? "Chưa gán";
      if (!map.has(k)) map.set(k, { name: n, issues: [] });
      map.get(k)!.issues.push(iss);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(([key, v]) => ({ key, ...v }));
  }, [sprintIssues, groupByMember]);

  // ── loaders ───────────────────────────────────────────────────────────────
  const loadHistory = useCallback(async () => {
    if (!sprintId) return;
    try {
      setMeetings(await api.meetings(sprintId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [sprintId]);

  const loadForDate = useCallback(
    async (d: string) => {
      if (!sprintId) return;
      setError(null);
      setSavedAt(null);
      setPrefillErrors([]);
      try {
        const list = await api.meetings(sprintId);
        setMeetings(list);
        const match = list.find((m) => m.meeting_date === d);
        if (match) {
          const full = await api.meeting(match.id);
          setNotes(full.general_notes ?? "");
          setEntries(full.entries.length ? full.entries : [blankEntry()]);
        } else {
          setNotes("");
          setEntries([blankEntry()]);
        }
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [sprintId],
  );

  const loadIssues = async () => {
    if (!sprintId) return;
    setLoadingIssues(true);
    try {
      setSprintIssues(await api.sprintIssues(sprintId));
    } catch {
      // non-fatal
    } finally {
      setLoadingIssues(false);
    }
  };

  useEffect(() => { loadForDate(date); }, [sprintId, date]); // eslint-disable-line
  useEffect(() => { loadHistory(); }, [loadHistory]);

  // ── entry helpers ─────────────────────────────────────────────────────────
  const updateEntry = (idx: number, field: keyof DailyEntry, value: string) =>
    setEntries((prev) => prev.map((e, i) => (i === idx ? { ...e, [field]: value } : e)));

  const addEntry = () => setEntries((prev) => [...prev, blankEntry()]);
  const removeEntry = (idx: number) =>
    setEntries((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));

  // ── issue picker actions ──────────────────────────────────────────────────
  const appendToEntry = (idx: number, field: Field, text: string) => {
    setEntries((prev) =>
      prev.map((e, i) => {
        if (i !== idx) return e;
        const cur = (e[field] ?? "").trimEnd();
        return { ...e, [field]: cur ? `${cur}\n${text}` : text };
      }),
    );
  };

  // Add issue into the entry matching this issue's assignee (or create new entry)
  const addIssueByAssignee = (issue: Issue, field: Field) => {
    const assignee = issue.assignee ?? "";
    const text = fmtIssue(issue);
    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.member_name === assignee);
      if (idx >= 0) {
        const cur = (prev[idx][field] ?? "").trimEnd();
        return prev.map((e, i) => i === idx ? { ...e, [field]: cur ? `${cur}\n${text}` : text } : e);
      }
      return [
        ...prev,
        {
          member_name: assignee,
          yesterday: field === "yesterday" ? text : "",
          today: field === "today" ? text : "",
          blockers: field === "blockers" ? text : "",
          position: prev.length,
        },
      ];
    });
  };

  // Create blank entries for every unique assignee not yet in the form
  const initFromAssignees = () => {
    const names = Array.from(
      new Set(sprintIssues.map((i) => i.assignee ?? "Chưa gán"))
    ).sort();
    const existing = new Set(entries.map((e) => e.member_name).filter(Boolean));
    const toAdd = names.filter((n) => !existing.has(n));
    if (toAdd.length === 0) return;
    setEntries((prev) => [
      ...prev.filter((e) => e.member_name.trim()),
      ...toAdd.map((n) => blankEntry(n)),
    ]);
  };

  // ── drag & drop handlers ──────────────────────────────────────────────────
  const onTextareaDragOver = (e: React.DragEvent, idx: number, field: Field) => {
    e.preventDefault();
    setDragTarget({ idx, field });
  };
  const onTextareaDragLeave = () => setDragTarget(null);
  const onTextareaDrop = (e: React.DragEvent, idx: number, field: Field) => {
    e.preventDefault();
    setDragTarget(null);
    const text = e.dataTransfer.getData("text/plain");
    if (text) appendToEntry(idx, field, text);
  };

  const isDropTarget = (idx: number, field: Field) =>
    dragTarget?.idx === idx && dragTarget?.field === field;

  // ── jira auto-fill ────────────────────────────────────────────────────────
  const autofillFromJira = async () => {
    if (!sprintId) return;
    setPrefilling(true);
    setError(null);
    setPrefillErrors([]);
    try {
      const result = await api.dailyPrefill(sprintId, date);
      if (result.errors.length) setPrefillErrors(result.errors);
      if (result.members.length > 0) {
        setEntries(result.members.map((m, i) => prefillMemberToEntry(m, i)));
      } else if (!result.errors.length) {
        setError("Jira không trả về dữ liệu — kiểm tra kết nối hoặc dùng chế độ chọn thủ công.");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPrefilling(false);
    }
  };

  // ── save ──────────────────────────────────────────────────────────────────
  const save = async () => {
    if (!sprintId) return;
    setSaving(true);
    setError(null);
    try {
      await api.saveMeeting({
        sprint_id: sprintId,
        meeting_date: date,
        general_notes: notes || null,
        entries: entries
          .filter((e) => e.member_name.trim())
          .map((e, i) => ({
            member_name: e.member_name,
            yesterday: e.yesterday || null,
            today: e.today || null,
            blockers: e.blockers || null,
            position: i,
          })),
      });
      setSavedAt(new Date().toLocaleTimeString());
      await loadHistory();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // ── open picker ───────────────────────────────────────────────────────────
  const openPicker = () => {
    setRightPanel("picker");
    if (sprintIssues.length === 0) loadIssues();
  };

  if (!sprintId) {
    return <div className="empty">Chưa chọn sprint. Hãy chọn sprint ở thanh trên.</div>;
  }

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <div>
      <h1 className="page-title">Daily Meeting — {currentSprint?.name ?? ""}</h1>
      <p className="page-sub">
        Ghi lại nội dung daily standup. Kéo issue từ bảng bên phải vào các ô, hoặc dùng nút quick-add.
      </p>

      {error && <div className="banner error">{error}</div>}
      {prefillErrors.length > 0 && (
        <div className="banner warn" style={{ marginBottom: 12 }}>
          <b>Cảnh báo từ Jira:</b>
          <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
            {prefillErrors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </div>
      )}

      <div className="grid cols-2">
        {/* ── left: form ── */}
        <div>
          {/* Toolbar */}
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div className="row">
                <span className="label">Ngày họp</span>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  className="ghost small"
                  onClick={openPicker}
                  title="Mở bảng chọn issue từ sprint"
                >
                  📋 Issue sprint
                </button>
                <button
                  className="ghost small"
                  onClick={autofillFromJira}
                  disabled={prefilling}
                  title="Tự động điền theo changelog Jira"
                >
                  {prefilling ? "Đang tải…" : "⚡ Auto Jira"}
                </button>
                {savedAt && <span className="muted">Đã lưu {savedAt}</span>}
                <button onClick={save} disabled={saving}>
                  {saving ? "Đang lưu…" : "Lưu"}
                </button>
              </div>
            </div>
          </div>

          {/* Entry cards */}
          {entries.map((e, idx) => (
            <div className="entry-card" key={idx}>
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
                <input
                  placeholder="Tên thành viên"
                  value={e.member_name}
                  style={{ fontWeight: 600, minWidth: 200 }}
                  onChange={(ev) => updateEntry(idx, "member_name", ev.target.value)}
                />
                <button className="ghost small" onClick={() => removeEntry(idx)}>Xóa</button>
              </div>
              <div className="entry-grid">
                {(["yesterday", "today", "blockers"] as Field[]).map((field) => (
                  <div key={field}>
                    <span className={`field-label${field === "blockers" ? " blk" : ""}`}>
                      {field === "yesterday" ? "Hôm qua" : field === "today" ? "Hôm nay" : "Rào cản"}
                    </span>
                    <textarea
                      value={(e[field] as string) ?? ""}
                      onChange={(ev) => updateEntry(idx, field, ev.target.value)}
                      style={
                        isDropTarget(idx, field)
                          ? { borderColor: "var(--accent)", background: "rgba(76,141,255,.08)" }
                          : {}
                      }
                      onDragOver={(ev) => onTextareaDragOver(ev, idx, field)}
                      onDragLeave={onTextareaDragLeave}
                      onDrop={(ev) => onTextareaDrop(ev, idx, field)}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}

          <button className="ghost" onClick={addEntry}>+ Thêm thành viên</button>

          <div className="spacer" />
          <div className="card">
            <span className="field-label">Ghi chú chung</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Quyết định, rủi ro, action items…"
            />
          </div>
        </div>

        {/* ── right: history / picker ── */}
        <div>
          {/* Tab bar */}
          <div style={{ display: "flex", marginBottom: 0 }}>
            {(["history", "picker"] as RightPanel[]).map((p) => (
              <button
                key={p}
                className="ghost"
                style={{
                  flex: 1,
                  borderRadius: p === "history" ? "8px 0 0 0" : "0 8px 0 0",
                  borderBottom: "none",
                  borderRight: p === "history" ? "none" : undefined,
                  background: rightPanel === p ? "var(--panel)" : "var(--panel-2)",
                  color: rightPanel === p ? "var(--accent)" : "var(--muted)",
                  fontWeight: 600,
                  fontSize: 13,
                }}
                onClick={() => (p === "picker" ? openPicker() : setRightPanel("history"))}
              >
                {p === "history" ? "Lịch sử" : "📋 Issues sprint"}
              </button>
            ))}
          </div>

          {/* History panel */}
          {rightPanel === "history" && (
            <div className="card" style={{ borderRadius: "0 var(--radius) var(--radius) var(--radius)" }}>
              <h3>Lịch sử daily ({meetings.length})</h3>
              {meetings.length === 0 ? (
                <p className="muted">Chưa có buổi daily nào được lưu cho sprint này.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Ngày</th>
                      <th style={{ textAlign: "right" }}>Số người</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meetings.map((m) => (
                      <tr key={m.id} style={{ cursor: "pointer" }} onClick={() => setDate(m.meeting_date)}>
                        <td>
                          {m.meeting_date}
                          {m.meeting_date === date && (
                            <span className="badge state-active" style={{ marginLeft: 8 }}>
                              đang xem
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: "right" }}>{m.entry_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Issue picker panel */}
          {rightPanel === "picker" && (
            <div
              className="card"
              style={{ borderRadius: "0 var(--radius) var(--radius) var(--radius)", padding: 0, overflow: "hidden" }}
            >
              {/* Picker toolbar */}
              <div
                className="row"
                style={{
                  padding: "12px 16px",
                  borderBottom: "1px solid var(--border)",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 6,
                }}
              >
                <div className="row" style={{ gap: 6 }}>
                  <button className="ghost small" onClick={loadIssues} disabled={loadingIssues}>
                    {loadingIssues ? "Đang tải…" : "↻ Tải lại"}
                  </button>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={groupByMember}
                      onChange={(e) => setGroupByMember(e.target.checked)}
                      style={{ width: 14, height: 14, accentColor: "var(--accent)" }}
                    />
                    Nhóm theo người
                  </label>
                </div>
                <button
                  className="ghost small"
                  onClick={initFromAssignees}
                  disabled={sprintIssues.length === 0}
                  title="Tạo ô cho mỗi assignee chưa có trong form"
                >
                  + Tạo nhóm từ assignee
                </button>
              </div>

              {/* Issue list */}
              <div style={{ maxHeight: 580, overflowY: "auto", padding: "10px 14px" }}>
                {sprintIssues.length === 0 ? (
                  <p className="muted" style={{ textAlign: "center", padding: "24px 0" }}>
                    {loadingIssues ? "Đang tải issue…" : "Bấm ↻ Tải lại để lấy danh sách issue."}
                  </p>
                ) : (
                  issueGroups.map((group) => (
                    <div key={group.key} style={{ marginBottom: 14 }}>
                      {groupByMember && (
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "var(--accent)",
                            marginBottom: 6,
                            paddingBottom: 4,
                            borderBottom: "1px solid var(--border)",
                          }}
                        >
                          {group.name}
                          <span className="muted" style={{ fontWeight: 400, marginLeft: 6 }}>
                            ({group.issues.length})
                          </span>
                        </div>
                      )}
                      {group.issues.map((issue) => (
                        <IssueChip
                          key={issue.id}
                          issue={issue}
                          onQuickAdd={addIssueByAssignee}
                          entries={entries}
                          onAddToEntry={appendToEntry}
                        />
                      ))}
                    </div>
                  ))
                )}
              </div>

              {sprintIssues.length > 0 && (
                <div
                  className="muted"
                  style={{ fontSize: 12, padding: "8px 16px", borderTop: "1px solid var(--border)" }}
                >
                  {sprintIssues.length} issue • Kéo thả vào ô hoặc dùng nút [Qua] [Nay] [Chặn]
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── IssueChip sub-component ───────────────────────────────────────────────

interface IssueChipProps {
  issue: Issue;
  onQuickAdd: (issue: Issue, field: Field) => void;
  entries: DailyEntry[];
  onAddToEntry: (idx: number, field: Field, text: string) => void;
}

function IssueChip({ issue, onQuickAdd }: IssueChipProps) {
  const [showTargets, setShowTargets] = useState(false);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", fmtIssue(issue));
        e.dataTransfer.effectAllowed = "copy";
      }}
      style={{
        padding: "8px 10px",
        background: "var(--bg)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        cursor: "grab",
        marginBottom: 6,
        userSelect: "none",
        transition: "border-color .15s",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--accent)")}
      onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
    >
      {/* Top row: status + key + summary */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
        <span
          style={{
            ...statusBadgeStyle(issue.status_category),
            borderRadius: 999,
            padding: "1px 7px",
            fontSize: 11,
            fontWeight: 600,
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          {statusLabel(issue.status_category, issue.status)}
        </span>
        <span style={{ fontSize: 13, lineHeight: 1.4, flex: 1 }}>
          <span style={{ fontWeight: 600, color: "var(--accent)" }}>{issue.key}</span>
          {"  "}
          {issue.summary}
          {issue.story_points != null && (
            <span className="muted" style={{ marginLeft: 6, fontSize: 11 }}>
              {issue.story_points}pts
            </span>
          )}
        </span>
        <span
          style={{ color: "var(--muted)", fontSize: 13, cursor: "pointer", flexShrink: 0, lineHeight: 1 }}
          title="Thêm vào…"
          onClick={() => setShowTargets((v) => !v)}
        >
          ＋
        </span>
      </div>

      {/* Type badge */}
      {issue.issue_type && (
        <div style={{ marginTop: 4, marginLeft: 0 }}>
          <span
            className="muted"
            style={{ fontSize: 11, background: "var(--panel-2)", padding: "1px 6px", borderRadius: 4 }}
          >
            {issue.issue_type}
          </span>
          {issue.assignee && (
            <span className="muted" style={{ fontSize: 11, marginLeft: 6 }}>
              {issue.assignee}
            </span>
          )}
        </div>
      )}

      {/* Quick-add buttons */}
      {showTargets && (
        <div className="row" style={{ marginTop: 8, gap: 4 }}>
          <span className="muted" style={{ fontSize: 12 }}>Thêm vào:</span>
          {(
            [
              { field: "yesterday" as Field, label: "Hôm qua" },
              { field: "today" as Field, label: "Hôm nay" },
              { field: "blockers" as Field, label: "Rào cản" },
            ] as { field: Field; label: string }[]
          ).map(({ field, label }) => (
            <button
              key={field}
              className="ghost small"
              style={field === "blockers" ? { color: "var(--amber)", borderColor: "var(--amber)" } : {}}
              onClick={() => {
                onQuickAdd(issue, field);
                setShowTargets(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
