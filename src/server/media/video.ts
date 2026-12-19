import { spawn } from "node:child_process";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { env } from "@/lib/env";
import { logUnexpected } from "@/server/log";
import { mediaFilePath, metaPath, spritePath, tempPath } from "./storage";

// Videos in the library are played straight from the server by the browser, so they must be in a
// format every browser plays. Anything in a common container with H.264/AV1/VP8/VP9 video is repacked
// (no re-encoding, so it is fast and loses nothing) into an MP4 or WebM that starts playing at once.

export type VideoInfo = { durationSec: number; width: number; height: number; container: "mp4" | "webm" };

/** What the preview sheet looks like: one small frame every `interval` seconds, laid out in a grid. */
export type SpriteMeta = { interval: number; cols: number; rows: number; frames: number; tw: number; th: number };
export type VideoMeta = { durationSec: number; width: number; height: number; sprite: SpriteMeta | null };

function run(cmd: string, args: string[], timeoutMs: number): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => {
      stdout = (stdout + d.toString()).slice(-20000);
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

const MP4_VIDEO = new Set(["h264", "av1"]);
const MP4_AUDIO = new Set(["aac", "mp3"]);
const WEBM_VIDEO = new Set(["vp8", "vp9", "av1"]);
const WEBM_AUDIO = new Set(["opus", "vorbis"]);

/** Reads a file's streams with ffprobe. Null when it is not a video a browser can play (after repacking). */
export async function inspectVideo(file: string): Promise<VideoInfo | null> {
  let probe;
  try {
    probe = await run(env.FFPROBE_PATH, ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height:format=duration", "-of", "json", file], 120_000);
  } catch {
    return null;
  }
  if (probe.code !== 0) return null;
  let data: { streams?: { codec_type?: string; codec_name?: string; width?: number; height?: number }[]; format?: { duration?: string } };
  try {
    data = JSON.parse(probe.stdout);
  } catch {
    return null;
  }
  const streams = data.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  if (!video?.codec_name || !video.width || !video.height) return null;
  const audio = streams.filter((s) => s.codec_type === "audio");
  const duration = Number(data.format?.duration);
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const v = video.codec_name;
  const audioNames = audio.map((a) => a.codec_name ?? "");
  const mp4 = MP4_VIDEO.has(v) && audioNames.every((a) => MP4_AUDIO.has(a));
  const webm = WEBM_VIDEO.has(v) && audioNames.every((a) => WEBM_AUDIO.has(a));
  if (!mp4 && !webm) return null;
  return { durationSec: duration, width: video.width, height: video.height, container: mp4 ? "mp4" : "webm" };
}

/** Repacks `input` into `target` as a streamable MP4 (moov atom first) or WebM, without re-encoding. */
export async function repack(input: string, id: string, container: "mp4" | "webm"): Promise<void> {
  const temp = tempPath(id);
  const args =
    container === "mp4"
      ? ["-y", "-v", "error", "-i", input, "-map", "0:v:0", "-map", "0:a?", "-c", "copy", "-movflags", "+faststart", "-f", "mp4", temp]
      : ["-y", "-v", "error", "-i", input, "-map", "0:v:0", "-map", "0:a?", "-c", "copy", "-f", "webm", temp];
  const res = await run(env.FFMPEG_PATH, args, 30 * 60_000);
  if (res.code !== 0) {
    await rm(temp, { force: true });
    throw new Error(`ffmpeg could not repack the file: ${res.stderr.trim().slice(-300)}`);
  }
  await rename(temp, mediaFilePath(id));
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** The layout of the preview sheet for a video of this length and shape. */
export function spriteLayout(durationSec: number, width: number, height: number): SpriteMeta {
  const interval = Math.max(1, Math.ceil(durationSec / 100));
  const frames = Math.min(100, Math.max(1, Math.ceil(durationSec / interval)));
  const cols = Math.min(10, frames);
  const rows = Math.ceil(frames / cols);
  const landscape = width >= height;
  const tw = landscape ? 160 : even((160 * width) / height);
  const th = landscape ? even((160 * height) / width) : 160;
  return { interval, cols, rows, frames, tw, th };
}

const SPRITE_MAX_SECONDS = 3 * 3600;

/**
 * Builds the preview sheet and writes the details file. Runs after the upload has answered, so a long
 * video never holds the request; the details file appears only once the sheet is ready, and the page
 * shows previews only when it exists. A failure leaves the video without previews, nothing else.
 */
export async function buildPreview(id: string, info: VideoInfo): Promise<void> {
  let sprite: SpriteMeta | null = null;
  if (info.durationSec <= SPRITE_MAX_SECONDS) {
    const layout = spriteLayout(info.durationSec, info.width, info.height);
    const temp = `${spritePath(id)}.tmp.jpg`;
    try {
      const res = await run(
        env.FFMPEG_PATH,
        ["-y", "-v", "error", "-i", mediaFilePath(id), "-an", "-vf", `fps=1/${layout.interval},scale=${layout.tw}:${layout.th},tile=${layout.cols}x${layout.rows}`, "-frames:v", "1", "-q:v", "6", temp],
        15 * 60_000,
      );
      if (res.code === 0) {
        await rename(temp, spritePath(id));
        sprite = layout;
      } else {
        await rm(temp, { force: true });
      }
    } catch (e) {
      await rm(temp, { force: true });
      logUnexpected("media.sprite", e);
    }
  }
  const meta: VideoMeta = { durationSec: info.durationSec, width: info.width, height: info.height, sprite };
  await writeFile(metaPath(id), JSON.stringify(meta));
}

/** A video's details, or null when there are none (not a video, or the sheet is still being made). */
export async function readVideoMeta(id: string): Promise<VideoMeta | null> {
  try {
    return JSON.parse(await readFile(metaPath(id), "utf8")) as VideoMeta;
  } catch {
    return null;
  }
}
