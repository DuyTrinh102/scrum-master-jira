import { NavLink, Outlet } from "react-router-dom";
import { useSelection } from "./store";

const links = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/daily", label: "Daily Meeting" },
  { to: "/burndown", label: "Burndown" },
  { to: "/velocity", label: "Velocity" },
  { to: "/settings", label: "Kết nối Jira" },
];

export default function App() {
  const { boards, sprints, boardId, sprintId, selectBoard, selectSprint } = useSelection();

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          Scrum<span>Master</span>
        </div>
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            className={({ isActive }) => "nav-link" + (isActive ? " active" : "")}
          >
            <span>{l.label}</span>
          </NavLink>
        ))}
      </aside>

      <div className="main">
        <header className="topbar">
          <span className="label">Board</span>
          <select
            value={boardId ?? ""}
            onChange={(e) => selectBoard(e.target.value ? Number(e.target.value) : null)}
          >
            {boards.length === 0 && <option value="">— chưa có board —</option>}
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <span className="label">Sprint</span>
          <select
            value={sprintId ?? ""}
            onChange={(e) => selectSprint(e.target.value ? Number(e.target.value) : null)}
          >
            {sprints.length === 0 && <option value="">— chưa có sprint —</option>}
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.state === "active" ? "● đang chạy" : ""}
              </option>
            ))}
          </select>

          <div className="grow" />
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
