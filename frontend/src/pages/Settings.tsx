import { useEffect, useState } from "react";
import { api } from "../api";
import { useSelection } from "../store";
import type { Board, SyncResult, SyncStatus } from "../types";

export default function Settings() {
  const { reloadBoards, reloadSprints } = useSelection();

  // --- Jira connection ---
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [connError, setConnError] = useState<string | null>(null);

  // --- Project filter ---
  const [boards, setBoards] = useState<Board[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [ipStatus, setIpStatus] = useState("In Progress");
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const checkStatus = async () => {
    setConnError(null);
    try {
      setStatus(await api.syncStatus());
    } catch (e) {
      setConnError((e as Error).message);
    }
  };

  const loadSettings = async () => {
    try {
      const [b, s] = await Promise.all([api.boards(), api.getSettings()]);
      setBoards(b);
      setIpStatus(s.daily_inprogress_status || "In Progress");
      const keys = s.sync_project_keys
        ? new Set(s.sync_project_keys.split(",").map((k) => k.trim()).filter(Boolean))
        : new Set<string>();
      setSelectedKeys(keys);
    } catch {
      // boards may be empty if not synced yet
    }
  };

  useEffect(() => {
    checkStatus();
    loadSettings();
  }, []);

  const runSync = async () => {
    setSyncing(true);
    setConnError(null);
    setSyncResult(null);
    try {
      const r = await api.syncAll();
      setSyncResult(r);
      await reloadBoards();
      await reloadSprints();
      await loadSettings(); // refresh board list after sync
    } catch (e) {
      setConnError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      await api.saveSettings({
        sync_project_keys: Array.from(selectedKeys).join(","),
        daily_inprogress_status: ipStatus,
      });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 3000);
    } catch (e) {
      setConnError((e as Error).message);
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Danh sách project keys duy nhất từ các board đã sync
  const projectOptions = Array.from(
    new Map(
      boards
        .filter((b) => b.project_key)
        .map((b) => [b.project_key!, b])
    ).entries()
  ).sort((a, b) => a[0].localeCompare(b[0]));

  return (
    <div>
      <h1 className="page-title">Kết nối Jira & Cấu hình</h1>
      <p className="page-sub">
        Quản lý kết nối Jira, lọc project cần đồng bộ, và cài đặt daily meeting.
      </p>

      {connError && <div className="banner error">{connError}</div>}

      <div className="grid cols-2" style={{ marginBottom: 20 }}>
        {/* Trạng thái kết nối */}
        <div className="card">
          <h3>Trạng thái kết nối</h3>
          {status ? (
            <div>
              <p>
                <span className={"dot " + (status.connected ? "on" : "off")} />
                {status.connected ? "Đã kết nối" : "Chưa kết nối"}
              </p>
              <p className="muted">URL: {status.base_url}</p>
              {status.user && <p className="muted">Tài khoản: {status.user}</p>}
              {status.story_points_field && (
                <p className="muted">Field điểm: {status.story_points_field}</p>
              )}
              {!status.configured && (
                <div className="banner warn" style={{ marginTop: 10 }}>
                  Điền <code>JIRA_BASE_URL</code> và <code>JIRA_PAT</code> trong file{" "}
                  <code>.env</code> rồi khởi động lại backend.
                </div>
              )}
              <div className="row" style={{ marginTop: 10 }}>
                <button className="ghost small" onClick={checkStatus}>
                  Kiểm tra lại
                </button>
              </div>
            </div>
          ) : (
            <p className="muted">Đang kiểm tra…</p>
          )}
        </div>

        {/* Đồng bộ */}
        <div className="card">
          <h3>Đồng bộ dữ liệu</h3>
          <p className="muted">
            {selectedKeys.size > 0
              ? `Sẽ đồng bộ ${selectedKeys.size} project đã chọn bên dưới.`
              : "Sẽ đồng bộ tất cả board Scrum (chưa lọc project)."}
          </p>
          <button onClick={runSync} disabled={syncing || !status?.connected}>
            {syncing ? "Đang đồng bộ…" : "Đồng bộ ngay"}
          </button>
          {syncResult && (
            <div className="banner ok" style={{ marginTop: 12 }}>
              {syncResult.message} — {syncResult.boards} board · {syncResult.sprints} sprint ·{" "}
              {syncResult.issues} issue
            </div>
          )}
        </div>
      </div>

      {/* Project filter */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h3>
          Lọc project cần đồng bộ
          {selectedKeys.size > 0 && (
            <span className="badge state-active" style={{ marginLeft: 10, fontSize: 12 }}>
              {selectedKeys.size} đã chọn
            </span>
          )}
        </h3>
        <p className="muted" style={{ marginBottom: 14 }}>
          Chọn những project bạn muốn theo dõi. Nếu không chọn gì, hệ thống sẽ đồng bộ{" "}
          <b>tất cả</b> board.{" "}
          {boards.length === 0 && "Bấm «Đồng bộ ngay» lần đầu để kéo danh sách boards về."}
        </p>

        {projectOptions.length > 0 ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 8,
              maxHeight: 360,
              overflowY: "auto",
              marginBottom: 14,
            }}
          >
            {projectOptions.map(([key, board]) => (
              <label
                key={key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 10px",
                  borderRadius: 8,
                  cursor: "pointer",
                  background: selectedKeys.has(key) ? "rgba(76,141,255,.12)" : "var(--panel-2)",
                  border: `1px solid ${selectedKeys.has(key) ? "var(--accent)" : "var(--border)"}`,
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedKeys.has(key)}
                  onChange={() => toggleKey(key)}
                  style={{ accentColor: "var(--accent)", width: 15, height: 15 }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{key}</div>
                  <div className="muted" style={{ fontSize: 11 }}>
                    {board.project_name || board.name}
                  </div>
                </div>
              </label>
            ))}
          </div>
        ) : (
          <p className="muted">Chưa có board nào — đồng bộ lần đầu để thấy danh sách.</p>
        )}

        <div className="row" style={{ gap: 8 }}>
          <button className="ghost small" onClick={() => setSelectedKeys(new Set())}>
            Bỏ chọn tất cả
          </button>
          <button
            className="ghost small"
            onClick={() => setSelectedKeys(new Set(projectOptions.map(([k]) => k)))}
          >
            Chọn tất cả
          </button>
        </div>
      </div>

      {/* Cài đặt daily */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h3>Cài đặt Daily Meeting</h3>
        <p className="muted" style={{ marginBottom: 10 }}>
          Tên trạng thái "In Progress" trong Jira của bạn (dùng cho tính năng tự động điền).
          Mặc định là <code>In Progress</code>.
        </p>
        <div className="row">
          <span className="label">Tên trạng thái In Progress</span>
          <input
            value={ipStatus}
            onChange={(e) => setIpStatus(e.target.value)}
            style={{ width: 220 }}
            placeholder="In Progress"
          />
        </div>
      </div>

      <div className="row">
        <button onClick={saveSettings} disabled={savingSettings}>
          {savingSettings ? "Đang lưu…" : "Lưu cấu hình"}
        </button>
        {settingsSaved && <span className="muted">✓ Đã lưu</span>}
      </div>
    </div>
  );
}
