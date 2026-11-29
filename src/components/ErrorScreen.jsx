"use client";

import { useEffect } from "react";
import StatusPage, { StatusLink } from "./StatusPage";

/**
 * Error boundary screen. The real error stays in the console (and server
 * logs); users only get what happened and what they can do.
 */
export default function ErrorScreen({ error, reset, homeHref = "/", homeLabel = "Go to the home page" }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage
      title="This page didn't load"
      message="Something failed while loading it. Try again, and if it keeps happening, come back in a few minutes."
    >
      <button type="button" onClick={() => reset()} className="btn-primary">
        Try again
      </button>
      <StatusLink href={homeHref}>{homeLabel}</StatusLink>
    </StatusPage>
  );
}
