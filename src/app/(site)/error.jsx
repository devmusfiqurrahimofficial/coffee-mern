"use client";

import ErrorScreen from "../../components/ErrorScreen";

// Shown inside the site layout, so the header and footer stay usable.
export default function SiteError(props) {
  return <ErrorScreen {...props} />;
}
