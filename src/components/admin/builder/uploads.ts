import type { MessageKey } from "@/lib/i18n/en";
import type { FileRow } from "@/server/builder/content";
import type { BuilderStore, Upload } from "./store";

// Sends videos and files one after another, while the trainer goes on working anywhere in the
// admin. A video goes in small pieces, because the web server limits the size of one request, and
// a stopped upload goes on from the last piece that arrived.

export const MAX_VIDEO_BYTES = 2_000_000_000;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const VIDEO_ACCEPT = "video/*,.mkv,.mov,.mp4,.webm,.m4v,.avi";
const FILE_TYPES = ["pdf", "docx", "xlsx", "pptx", "txt", "csv", "png", "jpg", "jpeg", "zip"];
export const FILE_ACCEPT = FILE_TYPES.map((t) => `.${t}`).join(",");
const VIDEO_NAME = /\.(mp4|mov|mkv|webm|m4v|avi)$/i;
const PIECE_TRIES = 5;

/** What a dropped file is for, or the reason it cannot be used. */
export function fileFor(file: File): { kind: Upload["kind"] } | { error: MessageKey } {
  if (file.type.startsWith("video/") || VIDEO_NAME.test(file.name)) {
    return file.size > MAX_VIDEO_BYTES ? { error: "builder.upload.videoTooBig" } : { kind: "VIDEO" };
  }
  if (!FILE_TYPES.includes(file.name.split(".").pop()?.toLowerCase() ?? "")) return { error: "builder.upload.type" };
  return file.size > MAX_FILE_BYTES ? { error: "builder.upload.tooBig" } : { kind: "FILE" };
}

class Refused extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

/** XMLHttpRequest, because fetch cannot tell how much of a request has left. */
function send<T>(method: string, url: string, body: Blob | string, signal: AbortSignal, onSent?: (bytes: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    xhr.open(method, url);
    xhr.responseType = "json";
    xhr.setRequestHeader("Content-Type", typeof body === "string" ? "application/json" : "application/octet-stream");
    if (onSent) xhr.upload.onprogress = (e) => onSent(e.loaded);
    xhr.onload = () => (xhr.status < 300 ? resolve(xhr.response as T) : reject(new Refused(xhr.status, (xhr.response as { error?: string } | null)?.error ?? "")));
    xhr.onerror = () => reject(new Error("offline"));
    xhr.onabort = () => reject(new Error("stopped"));
    xhr.onloadend = () => signal.removeEventListener("abort", stop);
    signal.addEventListener("abort", stop);
    if (signal.aborted) return reject(new Error("stopped"));
    xhr.send(body);
  });
}

type Task = Upload & { file: File; stop: AbortController; videoId?: string; piece: number; pieceBytes: number };

export class Uploads {
  private tasks: Task[] = [];
  private running = new Set<Upload["kind"]>();
  private seq = 0;

  constructor(private store: BuilderStore, private onFile: (lessonId: string, file: FileRow) => void) {}

  private show(): void {
    this.store.setUploads(this.tasks.map(({ id, lessonId, kind, name, percent, state, error }) => {
      const old = this.store.state.uploads.find((u) => u.id === id);
      // Unchanged ones keep their identity, so only the row that moved draws again.
      return old && old.percent === percent && old.state === state && old.error === error ? old : { id, lessonId, kind, name, percent, state, error };
    }));
  }
  private set(task: Task, change: Partial<Task>): void {
    Object.assign(task, change);
    this.show();
  }

  add(lessonId: string, kind: Upload["kind"], file: File): void {
    // A lesson has one video: a new one takes the place of whatever was on its way.
    if (kind === "VIDEO") for (const t of this.tasks.filter((x) => x.lessonId === lessonId && x.kind === "VIDEO")) this.cancel(t.id);
    this.tasks.push({ id: `u${(this.seq += 1)}`, lessonId, kind, name: file.name, percent: 0, state: "waiting", error: null, file, stop: new AbortController(), piece: 0, pieceBytes: 0 });
    this.show();
    void this.run(kind);
  }

  retry(id: string): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return;
    this.set(task, { state: "waiting", error: null });
    void this.run(task.kind);
  }

  cancel(id: string): void {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return;
    task.stop.abort();
    this.tasks = this.tasks.filter((t) => t !== task);
    this.show();
  }
  cancelLessons(lessonIds: string[]): void {
    for (const t of this.tasks.filter((x) => lessonIds.includes(x.lessonId))) this.cancel(t.id);
  }

  /** One at a time, but a small file does not wait for a long video. */
  private async run(kind: Upload["kind"]): Promise<void> {
    if (this.running.has(kind)) return;
    this.running.add(kind);
    try {
      for (let task = this.next(kind); task; task = this.next(kind)) {
        this.set(task, { state: "sending" });
        try {
          // The lesson may have been made a moment ago; the server must know it first.
          if (!(await this.store.flush())) throw new Error("offline");
          await (task.kind === "VIDEO" ? this.sendVideo(task) : this.sendFile(task));
          this.tasks = this.tasks.filter((t) => t !== task);
          this.show();
        } catch (e) {
          if (!task.stop.signal.aborted) this.set(task, { state: "failed", error: messageFor(e) });
        }
      }
    } finally {
      this.running.delete(kind);
    }
  }
  private next(kind: Upload["kind"]): Task | undefined {
    return this.tasks.find((t) => t.kind === kind && t.state === "waiting");
  }

  private async sendFile(task: Task): Promise<void> {
    const query = new URLSearchParams({ lessonId: task.lessonId, name: task.name });
    const { file } = await send<{ file: FileRow }>("POST", `/api/admin/lesson-files?${query}`, task.file, task.stop.signal, (sent) => this.progress(task, sent));
    this.onFile(task.lessonId, file);
  }

  private async sendVideo(task: Task): Promise<void> {
    const { file, stop } = task;
    if (!task.videoId) {
      const r = await send<{ videoId: string; chunkBytes: number }>("POST", "/api/admin/videos", JSON.stringify({ lessonId: task.lessonId, name: file.name, size: file.size }), stop.signal);
      Object.assign(task, { videoId: r.videoId, pieceBytes: r.chunkBytes, piece: 0 });
      this.store.setInfo(task.lessonId, { video: { status: "UPLOADING", name: file.name, durationSec: null, error: null } });
    }
    for (; task.piece * task.pieceBytes < file.size; task.piece += 1) {
      const from = task.piece * task.pieceBytes;
      await this.sendPiece(task, file.slice(from, from + task.pieceBytes), from);
    }
    await send("POST", `/api/admin/videos/${task.videoId}/finish`, "{}", stop.signal);
    this.store.setInfo(task.lessonId, { video: { status: "PROCESSING", name: file.name, durationSec: null, error: null } });
  }

  private async sendPiece(task: Task, piece: Blob, from: number): Promise<void> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        await send("PUT", `/api/admin/videos/${task.videoId}/chunk?index=${task.piece}`, piece, task.stop.signal, (sent) => this.progress(task, from + sent));
        return;
      } catch (e) {
        const final = task.stop.signal.aborted || attempt === PIECE_TRIES || (e instanceof Refused && e.status < 500 && e.status !== 429);
        if (final) throw e;
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      }
    }
  }

  private progress(task: Task, sent: number): void {
    const percent = Math.min(99, Math.floor((sent / task.file.size) * 100));
    if (percent > task.percent) this.set(task, { percent });
  }
}

function messageFor(e: unknown): MessageKey {
  if (e instanceof Refused) {
    if (e.code === "unsupported") return "builder.upload.wrongContent";
    if (e.code === "too_many") return "builder.upload.tooMany";
    if (e.status === 413) return "builder.upload.tooBig";
    // 404 and 409: the lesson or the half-sent video is gone (deleted or replaced elsewhere).
    if (e.status < 500) return "builder.upload.gone";
  }
  return "builder.upload.offline";
}
