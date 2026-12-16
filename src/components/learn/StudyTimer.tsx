"use client";

import { useEffect } from "react";
import { recordStudyAction } from "@/server/portal/actions";

const BEAT_MS = 60_000;

/**
 * Counts study time for the weekly chart: once a minute, while this lesson tab is visible, it
 * tells the server. The server ignores beats that come too fast, so several tabs count once.
 */
export function StudyTimer({ lessonId }: { lessonId: string }) {
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void recordStudyAction(lessonId).catch(() => undefined);
    }, BEAT_MS);
    return () => window.clearInterval(timer);
  }, [lessonId]);
  return null;
}
