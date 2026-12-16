import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { videoRoot } from "@/server/video/storage";

// Library images sit next to the lesson videos, on the same named volume, so the server needs no
// new mount. A media id is a cuid: only letters and digits ever reach the file system.
const ID = /^[a-z0-9]{20,40}$/;

export function isMediaId(id: string): boolean {
  return ID.test(id);
}

function filePath(id: string): string {
  if (!isMediaId(id)) throw new Error("invalid media id");
  return path.join(videoRoot(), "media", id);
}

export async function writeMediaFile(id: string, data: Buffer): Promise<void> {
  const target = filePath(id);
  await mkdir(path.dirname(target), { recursive: true });
  // Write beside the target and rename, so a reader never sees half a file during a replace.
  const temp = `${target}.tmp`;
  await writeFile(temp, data);
  const { rename } = await import("node:fs/promises");
  await rename(temp, target);
}

export async function readMediaFile(id: string): Promise<Buffer | null> {
  try {
    return await readFile(filePath(id));
  } catch {
    return null;
  }
}

export async function removeMediaFile(id: string): Promise<void> {
  await rm(filePath(id), { force: true });
}
