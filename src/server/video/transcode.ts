import { spawn } from "node:child_process";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { logUnexpected } from "@/server/log";
import { ensureDirs, hlsDir, keyPath, uploadPath } from "./storage";

const MAX_TRANSCODE_MS = 4 * 60 * 60 * 1000;
/** Length of every segment but the last (key frames are forced there); pacing counts with it. */
export const SEGMENT_SEC = 6;

function run(cmd: string, args: string[], timeoutMs: number): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => {
      stdout = (stdout + d.toString()).slice(-4000);
    });
    child.stderr.on("data", (d: Buffer) => {
      stderr = (stderr + d.toString()).slice(-4000);
    });
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

/** Seconds of video, or null when ffprobe finds no video stream. */
async function probeDuration(file: string): Promise<number | null> {
  const probe = await run(
    env.FFPROBE_PATH,
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_type:format=duration", "-of", "default=nw=1", file],
    60_000,
  );
  if (probe.code !== 0 || !probe.stdout.includes("codec_type=video")) return null;
  const m = /duration=([\d.]+)/.exec(probe.stdout);
  return m ? Math.max(1, Math.round(Number(m[1]))) : 1;
}

/**
 * Turns the uploaded original into AES-128 encrypted HLS (720p max, 6 s segments). The key lives
 * in the database and in keys/<id>.key (outside the served directory); the playlist points at
 * `enc.key`, which the stream route answers only for enrolled students.
 */
export async function transcodeVideo(videoId: string): Promise<void> {
  const video = await db.video.findUnique({ where: { id: videoId }, select: { keyHex: true } });
  if (!video) return;
  const input = uploadPath(videoId);
  const out = hlsDir(videoId);
  try {
    await ensureDirs();
    if (!(await stat(input).catch(() => null))) throw new Error("uploaded file is missing");
    const duration = await probeDuration(input);
    if (duration === null) throw new Error("the file has no readable video stream");

    await rm(out, { recursive: true, force: true });
    await mkdir(out, { recursive: true, mode: 0o700 });
    await writeFile(keyPath(videoId), Buffer.from(video.keyHex, "hex"), { mode: 0o600 });
    const infoFile = `${keyPath(videoId)}.info`;
    await writeFile(infoFile, `enc.key\n${keyPath(videoId)}\n`, { mode: 0o600 });

    const result = await run(
      "nice",
      [
        "-n", "10",
        env.FFMPEG_PATH,
        "-nostdin", "-y", "-loglevel", "error",
        "-i", input,
        "-map", "0:v:0", "-map", "0:a:0?",
        "-vf", "scale=-2:'min(720,ih)'",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-profile:v", "main", "-pix_fmt", "yuv420p",
        "-force_key_frames", `expr:gte(t,n_forced*${SEGMENT_SEC})`, "-sc_threshold", "0",
        "-c:a", "aac", "-b:a", "128k", "-ac", "2",
        "-threads", "2",
        "-f", "hls", "-hls_time", String(SEGMENT_SEC), "-hls_playlist_type", "vod",
        "-hls_segment_filename", path.join(out, "seg%05d.ts"),
        "-hls_key_info_file", infoFile,
        path.join(out, "index.m3u8"),
      ],
      MAX_TRANSCODE_MS,
    );
    await rm(infoFile, { force: true });
    if (result.code !== 0) throw new Error(`ffmpeg failed: ${result.stderr.trim().slice(-500) || `exit ${result.code}`}`);

    await db.video.update({ where: { id: videoId }, data: { status: "READY", durationSec: duration, error: null } });
    // Keep the original until the encrypted copy exists; after that it only wastes disk.
    await rm(input, { force: true });
    // The lesson shows its length when the trainer left the field empty.
    const row = await db.video.findUnique({ where: { id: videoId }, select: { lesson: { select: { id: true, durationSec: true } } } });
    if (row && row.lesson.durationSec === null) {
      await db.lesson.update({ where: { id: row.lesson.id }, data: { durationSec: duration } });
    }
  } catch (e) {
    await rm(out, { recursive: true, force: true }).catch(() => undefined);
    await rm(`${keyPath(videoId)}.info`, { force: true }).catch(() => undefined);
    const message = e instanceof Error ? e.message.slice(0, 600) : "unknown error";
    logUnexpected("transcodeVideo", e);
    await db.video.update({ where: { id: videoId }, data: { status: "FAILED", error: message } }).catch(() => undefined);
  }
}

/** Picks the oldest queued video and transcodes it; false when the queue is empty. */
export async function processNextVideo(): Promise<boolean> {
  const next = await db.video.findFirst({
    where: { status: "PROCESSING" },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  if (!next) return false;
  await transcodeVideo(next.id);
  return true;
}
