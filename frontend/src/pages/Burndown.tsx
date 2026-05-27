import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import { useSelection } from "../store";
import type { Burndown } from "../types";

function fmtDay(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

export default function BurndownPage() {
  const { sprintId, currentSprint } = useSelection();
  const [data, setData] = useState<Burndown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!sprintId) return;
    setLoading(true);
    setError(null);
    api
      .burndown(sprintId)
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [sprintId]);

  if (!sprintId) {
    return <div className="empty">Chưa chọn sprint. Hãy chọn sprint ở thanh trên.</div>;
  }

  const chartData =
    data?.points.map((p) => ({
      day: fmtDay(p.day),
      "Thực tế": p.remaining_points,
      "Lý tưởng": p.ideal_points,
    })) ?? [];

  return (
    <div>
      <h1 className="page-title">Burndown — {currentSprint?.name ?? ""}</h1>
      <p className="page-sub">
        Story points còn lại theo từng ngày so với đường lý tưởng. Tổng cam kết:{" "}
        <b>{data?.total_points ?? 0}</b> points.
      </p>

      {error && <div className="banner error">{error}</div>}

      <div className="card">
        {loading ? (
          <p className="muted">Đang tải…</p>
        ) : chartData.length === 0 ? (
          <p className="muted">
            Chưa đủ dữ liệu để vẽ burndown. Sprint cần có ngày bắt đầu/kết thúc và story points.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={420}>
            <LineChart data={chartData} margin={{ top: 10, right: 24, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2c3744" />
              <XAxis dataKey="day" stroke="#8b98a5" fontSize={12} />
              <YAxis stroke="#8b98a5" fontSize={12} />
              <Tooltip
                contentStyle={{
                  background: "#1a2029",
                  border: "1px solid #2c3744",
                  borderRadius: 8,
                  color: "#e6edf3",
                }}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="Lý tưởng"
                stroke="#8b98a5"
                strokeDasharray="6 4"
                dot={false}
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="Thực tế"
                stroke="#4c8dff"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="spacer" />
      <p className="muted" style={{ fontSize: 13 }}>
        Lưu ý: đường thực tế được dựng lại từ ngày các issue chuyển sang trạng thái Done
        (resolutiondate). Thay đổi phạm vi giữa sprint (thêm/bớt issue) chưa được phản ánh trong
        phiên bản này.
      </p>
    </div>
  );
}
