import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import App from "./App";
import { SelectionProvider } from "./store";
import Dashboard from "./pages/Dashboard";
import DailyMeeting from "./pages/DailyMeeting";
import BurndownPage from "./pages/Burndown";
import VelocityPage from "./pages/Velocity";
import Settings from "./pages/Settings";
import "./styles.css";

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "dashboard", element: <Dashboard /> },
      { path: "daily", element: <DailyMeeting /> },
      { path: "burndown", element: <BurndownPage /> },
      { path: "velocity", element: <VelocityPage /> },
      { path: "settings", element: <Settings /> },
    ],
  },
]);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <SelectionProvider>
      <RouterProvider router={router} />
    </SelectionProvider>
  </React.StrictMode>,
);
