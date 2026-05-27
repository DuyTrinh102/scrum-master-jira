import { useEffect, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import { useSelection } from "../store";
import type { Velocity } from "../types";

export default function VelocityPage() {
  const { boardId } = useSelection();
  const [data, setData] = useState<Velocity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!boardId) return;
    setLoading(true);
    setError(null);
    api
      .velocity(boardId)
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [boardId]);

  if (!boardId) {
    return <div className="empty">Chưa chọn board. Hãy chọn board ở thanh trên.</div>;
  }

  const chartData =
    data?.sprints.map((s) => ({
      name: s.sprint_name,
      "Cam kết": s.committed_points,
      "Hoàn thành": s.completed_points,
      state: s.state,
    })) ?? [];

  return (
    <div>
      <h1 className="page-title">Velocity</h1>
      <p className="page-sub">
        Story points hoàn thành qua các sprint. Velocity trung bình (sprint đã đóng):{" "}
        <b>{data?.average_velocity ?? 0}</b> points/sprint.
      </p>

      {error && <div className="banner error">{error}</div>}

      <div className="card">
        {loading ? (
          <p className="muted">Đang tải…</p>
        ) : chartData.length === 0 ? (
          <p className="muted">Chưa có sprint nào (active/closed) được đồng bộ cho board này.</p>
        ) : (
          <ResponsiveContainer width="100%" height={420}>
            <ComposedChart data={chartData} margin={{ top: 10, right: 24, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2c3744" />
              <XAxis dataKey="name" stroke="#8b98a5" fontSize={12} />
              <YAxis stroke="#8b98a5" fontSize={12} />
              <Tooltip
                contentStyle={{
                  background: "#1a2029",
                  border: "1px solid #2c3744",
                  borderRadius: 8,
                  color: "#e6edf3",
                }}
                cursor={{ fill: "rgba(255,255,255,0.04)" }}
              />
              <Legend />
              <Bar dataKey="Cam kết" fill="#3a4654" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Hoàn thành" radius={[4, 4, 0, 0]}>
                {chartData.map((d, i) => (
                  <Cell key={i} fill={d.state === "active" ? "#4c8dff" : "#2ea043"} />
                ))}
              </Bar>
              {data && data.average_velocity > 0 && (
                <Line
                  type="monotone"
                  dataKey={() => data.average_velocity}
                  stroke="#d29922"
                  strokeDasharray="6 4"
                  dot={false}
                  name="TB"
                  strokeWidth={2}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {data && data.sprints.length > 0 && (
        <>
          <div className="spacer" />
          <div className="card">
            <h3>Chi tiết theo sprint</h3>
            <table>
              <thead>
                <tr>
                  <th>Sprint</th>
                  <th>Trạng thái</th>
                  <th style={{ textAlign: "right" }}>Cam kết</th>
                  <th style={{ textAlign: "right" }}>Hoàn thành</th>
                  <th style={{ textAlign: "right" }}>Tỷ lệ</th>
                </tr>
              </thead>
              <tbody>
                {data.sprints
                  .slice()
                  .reverse()
                  .map((s) => (
                    <tr key={s.sprint_id}>
                      <td>{s.sprint_name}</td>
                      <td>
                        <span className={"badge state-" + s.state}>{s.state}</span>
                      </td>
                      <td style={{ textAlign: "right" }}>{s.committed_points}</td>
                      <td style={{ textAlign: "right" }}>{s.completed_points}</td>
                      <td style={{ textAlign: "right" }}>
                        {s.committed_points
                          ? Math.round((s.completed_points / s.committed_points) * 100)
                          : 0}
                        %
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
