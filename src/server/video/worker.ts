import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { logUnexpected } from "@/server/log";
import { ensureDirs, isVideoId, videoRoot } from "./storage";
import { processNextVideo } from "./transcode";

const POLL_MS = 5_000;
let started = false;

/** Files of videos that no longer exist in the database (deleted lesson/course) are removed. */
async function sweepOrphans(): Promise<void> {
  const root = videoRoot();
  const known = new Set((await db.video.findMany({ select: { id: true } })).map((v) => v.id));
  for (const [dir, strip] of [["uploads", ".part"], ["hls", ""], ["keys", ".key"]] as const) {
    const names = await readdir(path.join(/*turbopackIgnore: true*/ root, dir)).catch(() => []);
    for (const name of names) {
      const id = strip ? name.replace(new RegExp(`${strip.replace(".", "\\.")}$`), "") : name;
      if (isVideoId(id) && !known.has(id)) await rm(path.join(/*turbopackIgnore: true*/ root, dir, name), { recursive: true, force: true });
    }
  }
}

/** Starts the single in-process transcoding loop (idempotent). Never throws. */
export function startVideoWorker(): void {
  if (started) return;
  started = true;
  void (async () => {
    try {
      await ensureDirs();
      await sweepOrphans();
    } catch (e) {
      logUnexpected("videoWorker.init", e);
    }
    for (;;) {
      let worked = false;
      try {
        worked = await processNextVideo();
      } catch (e) {
        logUnexpected("videoWorker.loop", e);
      }
      if (!worked) await new Promise((r) => setTimeout(r, POLL_MS));
    }
  })();
}
