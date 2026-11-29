"use client";

import ErrorScreen from "../../components/ErrorScreen";

// Shown inside the dashboard layout, so the sidebar stays usable.
export default function DashboardError(props) {
  return <ErrorScreen {...props} homeHref="/dashboard" homeLabel="Back to the dashboard" />;
}
