"use client";

import { useState, type ReactNode } from "react";

/**
 * Keeps what it was first given. Around the player: when the page refreshes itself (video part done,
 * practice passed), new props must not restart the video that is playing. Give it a key per video.
 */
export function KeepFirst({ children }: { children: ReactNode }) {
  const [kept] = useState(children);
  return kept;
}
