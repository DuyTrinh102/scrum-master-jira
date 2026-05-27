import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { useSelection } from "../store";
import type { DailyEntry, DailyMeetingSummary, DailyPrefillMember } from "../types";

function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function blankEntry(): DailyEntry {
  return { member_name: "", yesterday: "", today: "", blockers: "", position: 0 };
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

export default function DailyMeeting() {
  const { sprintId, currentSprint } = useSelection();
  const [date, setDate] = useState<string>(todayLocal());
  const [entries, setEntries] = useState<DailyEntry[]>([blankEntry()]);
  const [notes, setNotes] = useState<string>("");
  const [meetings, setMeetings] = useState<DailyMeetingSummary[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prefilling, setPrefilling] = useState(false);
  const [prefillErrors, setPrefillErrors] = useState<string[]>([]);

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

  useEffect(() => {
    loadForDate(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprintId, date]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const updateEntry = (idx: number, field: keyof DailyEntry, value: string) => {
    setEntries((prev) =>
      prev.map((e, i) => (i === idx ? { ...e, [field]: value } : e)),
    );
  };

  const addEntry = () => setEntries((prev) => [...prev, blankEntry()]);
  const removeEntry = (idx: number) =>
    setEntries((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));

  const autofillFromJira = async () => {
    if (!sprintId) return;
    setPrefilling(true);
    setError(null);
    setPrefillErrors([]);
    try {
      const result = await api.dailyPrefill(sprintId, date);
      if (result.errors.length) {
        setPrefillErrors(result.errors);
      }
      if (result.members.length > 0) {
        setEntries(result.members.map((m, i) => prefillMemberToEntry(m, i)));
      } else if (!result.errors.length) {
        setError("Jira không trả về dữ liệu — hãy kiểm tra kết nối và đồng bộ lại.");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPrefilling(false);
    }
  };

  const save = async () => {
    if (!sprintId) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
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
      };
      await api.saveMeeting(payload);
      setSavedAt(new Date().toLocaleTimeString());
      await loadHistory();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!sprintId) {
    return <div className="empty">Chưa chọn sprint. Hãy chọn sprint ở thanh trên.</div>;
  }

  return (
    <div>
      <h1 className="page-title">Daily Meeting — {currentSprint?.name ?? ""}</h1>
      <p className="page-sub">
        Ghi lại nội dung daily standup cho từng thành viên: hôm qua đã làm gì, hôm nay làm gì, có
        vướng mắc gì.
      </p>

      {error && <div className="banner error">{error}</div>}
      {prefillErrors.length > 0 && (
        <div className="banner warn" style={{ marginBottom: 12 }}>
          <b>Cảnh báo từ Jira:</b>
          <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
            {prefillErrors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid cols-2">
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div className="row">
                <span className="label">Ngày họp</span>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button
                  className="ghost small"
                  onClick={autofillFromJira}
                  disabled={prefilling}
                  title="Tự động điền từ Jira theo ngày đã chọn"
                >
                  {prefilling ? "Đang tải từ Jira…" : "⚡ Tự động điền từ Jira"}
                </button>
                {savedAt && <span className="muted">Đã lưu lúc {savedAt}</span>}
                <button onClick={save} disabled={saving}>
                  {saving ? "Đang lưu…" : "Lưu buổi daily"}
                </button>
              </div>
            </div>
          </div>

          {entries.map((e, idx) => (
            <div className="entry-card" key={idx}>
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
                <input
                  placeholder="Tên thành viên"
                  value={e.member_name}
                  style={{ fontWeight: 600, minWidth: 220 }}
                  onChange={(ev) => updateEntry(idx, "member_name", ev.target.value)}
                />
                <button className="ghost small" onClick={() => removeEntry(idx)}>
                  Xóa
                </button>
              </div>
              <div className="entry-grid">
                <div>
                  <span className="field-label">Hôm qua</span>
                  <textarea
                    value={e.yesterday ?? ""}
                    onChange={(ev) => updateEntry(idx, "yesterday", ev.target.value)}
                  />
                </div>
                <div>
                  <span className="field-label">Hôm nay</span>
                  <textarea
                    value={e.today ?? ""}
                    onChange={(ev) => updateEntry(idx, "today", ev.target.value)}
                  />
                </div>
                <div>
                  <span className="field-label blk">Vướng mắc</span>
                  <textarea
                    value={e.blockers ?? ""}
                    onChange={(ev) => updateEntry(idx, "blockers", ev.target.value)}
                  />
                </div>
              </div>
            </div>
          ))}

          <button className="ghost" onClick={addEntry}>
            + Thêm thành viên
          </button>

          <div className="spacer" />
          <div className="card">
            <span className="field-label">Ghi chú chung của buổi họp</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Quyết định chung, rủi ro, action items…"
            />
          </div>
        </div>

        <div>
          <div className="card">
            <h3>Lịch sử daily ({meetings.length})</h3>
            {meetings.length === 0 ? (
              <p className="muted">Chưa có buổi daily nào được lưu cho sprint này.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th style={{ textAlign: "right" }}>Số người báo cáo</th>
                  </tr>
                </thead>
                <tbody>
                  {meetings.map((m) => (
                    <tr
                      key={m.id}
                      style={{ cursor: "pointer" }}
                      onClick={() => setDate(m.meeting_date)}
                    >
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

          <div className="card" style={{ marginTop: 16 }}>
            <h3>Hướng dẫn tự động điền</h3>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}>
              Bấm <b>⚡ Tự động điền từ Jira</b> để kéo dữ liệu công việc theo ngày họp đã chọn:
            </p>
            <ul className="muted" style={{ fontSize: 13, lineHeight: 1.8, paddingLeft: 18 }}>
              <li><b>Hôm qua</b>: issue chuyển sang "In Progress" vào ngày hôm qua.</li>
              <li><b>Hôm nay</b>: issue chuyển sang "In Progress" sáng nay.</li>
              <li><b>Vướng mắc</b>: issue đang gắn cờ Impediment.</li>
            </ul>
            <p className="muted" style={{ fontSize: 13 }}>
              Dữ liệu sẽ được nhóm theo người được giao (assignee). Bạn có thể chỉnh sửa trước khi
              lưu.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
