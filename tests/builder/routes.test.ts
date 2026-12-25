import { beforeEach, describe, expect, it, vi } from "vitest";

const readSessionToken = vi.fn<() => Promise<string | undefined>>();
vi.mock("@/server/auth/cookies", () => ({ readSessionToken: () => readSessionToken() }));

import { GET as videoStates, POST as beginVideo } from "@/app/api/admin/videos/route";
import { POST as addFile } from "@/app/api/admin/lesson-files/route";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { createSession } from "@/server/auth/session";
import { lessonFileSize } from "@/server/files/storage";
import { makeCourse, makeUser, resetDb } from "../helpers/db";
import { withTempVideoDir } from "./helpers";

withTempVideoDir();
const pdf = Buffer.from("%PDF-1.4 test");
let lessonId: string;
let courseId: string;

async function login(role: "ADMIN" | "STUDENT") {
  const token = await createSession((await makeUser({ role })).id);
  readSessionToken.mockImplementation(async () => token);
}
function upload(over: { lessonId?: string; name?: string; bytes?: Buffer; origin?: string } = {}) {
  const bytes = over.bytes ?? pdf;
  const url = new URL("/api/admin/lesson-files", env.APP_URL);
  url.search = new URLSearchParams({ lessonId: over.lessonId ?? lessonId, name: over.name ?? "তালিকা.pdf" }).toString();
  return addFile(new Request(url, { method: "POST", headers: { origin: over.origin ?? new URL(env.APP_URL).origin, "content-length": String(bytes.length) }, body: new Uint8Array(bytes) }));
}

beforeEach(async () => {
  await resetDb();
  courseId = (await makeCourse({ lessons: 1 })).id;
  lessonId = (await db.lesson.findFirstOrThrow()).id;
  await login("ADMIN");
});

describe("POST /api/admin/lesson-files", () => {
  it("stores the file of an admin", async () => {
    const res = await upload();
    expect(res.status).toBe(200);
    const { file } = await res.json();
    expect(file).toMatchObject({ title: "তালিকা", fileName: "তালিকা.pdf" });
    expect(await lessonFileSize(file.id)).toBe(pdf.length);
  });
  it("refuses students, visitors and other sites", async () => {
    expect((await upload({ origin: "https://evil.test" })).status).toBe(403);
    await login("STUDENT");
    expect((await upload()).status).toBe(403);
    readSessionToken.mockImplementation(async () => undefined);
    expect((await upload()).status).toBe(403);
    expect(await db.lessonFile.count()).toBe(0);
  });
  it("refuses wrong contents, too big files and unknown lessons", async () => {
    expect((await upload({ bytes: Buffer.from("MZ") })).status).toBe(400);
    expect((await upload({ bytes: Buffer.alloc(4 * 1024 * 1024 + 1) })).status).toBe(413);
    expect((await upload({ lessonId: "nope" })).status).toBe(404);
    expect((await upload({ name: "" })).status).toBe(400);
    expect(await db.lessonFile.count()).toBe(0);
  });
});

describe("/api/admin/videos", () => {
  const get = () => videoStates(new Request(new URL(`/api/admin/videos?courseId=${courseId}`, env.APP_URL)));
  it("tells an admin what the lessons hold, and nobody else", async () => {
    expect((await (await get()).json()).info[lessonId]).toMatchObject({ video: null, files: 0 });
    await login("STUDENT");
    expect((await get()).status).toBe(403);
  });
  it("a new video replaces the old one and the length read from it", async () => {
    await db.video.create({ data: { lessonId, originalName: "old", sizeBytes: 1, keyHex: "00", status: "READY", durationSec: 60 } });
    await db.lesson.update({ where: { id: lessonId }, data: { durationSec: 60 } });
    const res = await beginVideo(
      new Request(new URL("/api/admin/videos", env.APP_URL), { method: "POST", headers: { origin: new URL(env.APP_URL).origin }, body: JSON.stringify({ lessonId, name: "new.mp4", size: 10 }) }),
    );
    expect(res.status).toBe(200);
    expect((await (await get()).json()).info[lessonId]).toMatchObject({ durationSec: null, video: { status: "UPLOADING", name: "new.mp4" } });
  });
});
