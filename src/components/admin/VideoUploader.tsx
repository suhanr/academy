"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

type Labels = {
  choose: string;
  upload: string;
  uploading: string;
  finishing: string;
  failed: string;
  tooLarge: string;
  hint: string;
};

const MAX_BYTES = 2_000_000_000;
const MAX_RETRIES = 4;

async function sendChunk(videoId: string, index: number, blob: Blob): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(`/api/admin/videos/${encodeURIComponent(videoId)}/chunk?index=${index}`, {
        method: "PUT",
        body: blob,
        headers: { "Content-Type": "application/octet-stream" },
      });
      if (res.ok) return;
      if (res.status !== 429 && res.status < 500) throw new Error(`chunk rejected (${res.status})`);
      lastError = new Error(`chunk failed (${res.status})`);
    } catch (e) {
      lastError = e;
    }
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
  throw lastError instanceof Error ? lastError : new Error("chunk failed");
}

// Client component: strings come from the server page (no src/lib/i18n import here). The file is
// cut into small chunks because Cloudflare and nginx both cap the size of a single request.
export function VideoUploader({ lessonId, labels }: { lessonId: string; labels: Labels }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [phase, setPhase] = useState<"idle" | "sending" | "finishing">("idle");
  const [error, setError] = useState<string | null>(null);

  async function start() {
    const file = input.current?.files?.[0];
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError(labels.tooLarge);
      return;
    }
    setError(null);
    setBusy(true);
    setPercent(0);
    setPhase("sending");
    try {
      const begin = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, name: file.name, size: file.size }),
      });
      if (!begin.ok) throw new Error("begin failed");
      const { videoId, chunkBytes } = (await begin.json()) as { videoId: string; chunkBytes: number };
      const total = Math.ceil(file.size / chunkBytes);
      for (let i = 0; i < total; i++) {
        await sendChunk(videoId, i, file.slice(i * chunkBytes, Math.min(file.size, (i + 1) * chunkBytes)));
        setPercent(Math.round(((i + 1) / total) * 100));
      }
      setPhase("finishing");
      const done = await fetch(`/api/admin/videos/${encodeURIComponent(videoId)}/finish`, { method: "POST" });
      if (!done.ok) throw new Error("finish failed");
      if (input.current) input.current.value = "";
      router.refresh();
    } catch {
      setError(labels.failed);
      router.refresh();
    } finally {
      setBusy(false);
      setPhase("idle");
    }
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">
        {labels.choose}
        <input
          ref={input}
          type="file"
          accept="video/*,.mkv,.mov,.mp4,.webm"
          disabled={busy}
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-medium hover:file:bg-slate-200"
        />
      </label>
      <p className="text-xs text-slate-600">{labels.hint}</p>
      <button
        type="button"
        onClick={() => void start()}
        disabled={busy}
        className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {busy ? (phase === "finishing" ? labels.finishing : `${labels.uploading} ${percent}%`) : labels.upload}
      </button>
      {busy ? (
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-indigo-600 transition-all" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
