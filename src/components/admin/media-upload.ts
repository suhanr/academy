import type { MediaItem } from "@/server/media/service";

// Client helper (no server imports): sends a file of any size to the library in 4 MB pieces,
// because the web server and Cloudflare refuse big single requests.

const PIECE = 4 * 1024 * 1024;
const TRIES = 4;

async function json<T>(res: Response): Promise<T & { error?: string }> {
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? "generic");
  return data;
}

async function post<T>(body: unknown): Promise<T & { error?: string }> {
  return json<T>(await fetch("/api/admin/media/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
}

async function sendPiece(uploadId: string, offset: number, piece: Blob): Promise<void> {
  let last: unknown;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    try {
      const res = await fetch(`/api/admin/media/upload?id=${encodeURIComponent(uploadId)}&offset=${offset}`, { method: "PUT", body: piece });
      await json(res);
      return;
    } catch (e) {
      last = e;
      // A refusal (not found, out of order) will not get better by waiting; a dropped connection might.
      if (e instanceof Error && e.message !== "generic") throw e;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw last instanceof Error ? last : new Error("generic");
}

/** Uploads `file`; with `replaceId` it takes the place of that library file. `onProgress` gets 0..1; `onProcessing` fires when the server starts checking the finished file. */
export async function uploadToLibrary(file: File, opts: { replaceId?: string; onProgress?: (fraction: number) => void; onProcessing?: () => void } = {}): Promise<MediaItem> {
  const { uploadId } = await post<{ uploadId: string }>({ action: "begin" });
  for (let offset = 0; offset < file.size; offset += PIECE) {
    await sendPiece(uploadId, offset, file.slice(offset, offset + PIECE));
    opts.onProgress?.(Math.min(1, (offset + PIECE) / file.size));
  }
  opts.onProcessing?.();
  const { item } = await post<{ item: MediaItem }>({ action: "finish", uploadId, name: file.name, replaceId: opts.replaceId });
  return item;
}
