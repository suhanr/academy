import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const readSessionToken = vi.fn<() => Promise<string | undefined>>();
vi.mock("@/server/auth/cookies", () => ({ readSessionToken: () => readSessionToken() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: (): never => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { db } from "@/lib/db";
import { GET } from "@/app/api/stream/[videoId]/[file]/route";
import { PUT as putChunk } from "@/app/api/admin/videos/[id]/chunk/route";
import { POST as beginVideo } from "@/app/api/admin/videos/route";
import * as learnActions from "@/server/learning/actions";
import { createSession } from "@/server/auth/session";
import { hlsDir } from "@/server/video/storage";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let dir: string;
let videoId: string;
let lessonId: string;
let adminToken: string;
let studentToken: string;
let outsiderToken: string;

const KEY = "00112233445566778899aabbccddeeff"; // fake test key

function call(file: string, id = videoId) {
  return GET(new Request(`http://localhost/api/stream/${id}/${file}`), { params: Promise.resolve({ videoId: id, file }) });
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "academy-stream-"));
  process.env.VIDEO_DIR = dir;
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  await resetDb();
  const admin = await makeUser({ role: "ADMIN" });
  const student = await makeUser();
  const outsider = await makeUser();
  adminToken = await createSession(admin.id);
  studentToken = await createSession(student.id);
  outsiderToken = await createSession(outsider.id);
  const course = await makeCourse({ status: "PUBLISHED" });
  await db.enrollment.create({ data: { userId: student.id, courseId: course.id, source: "ADMIN" } });
  lessonId = (await db.lesson.findFirstOrThrow({ where: { module: { courseId: course.id } } })).id;
  const video = await db.video.create({
    data: { lessonId, originalName: "a.mp4", sizeBytes: 3, keyHex: KEY, status: "READY" },
  });
  videoId = video.id;
  await mkdir(hlsDir(videoId), { recursive: true });
  await writeFile(path.join(hlsDir(videoId), "index.m3u8"), "#EXTM3U\n");
  await writeFile(path.join(hlsDir(videoId), "seg00000.ts"), "segment-bytes");
  readSessionToken.mockResolvedValue(undefined);
});

describe("GET /api/stream", () => {
  it("refuses anonymous visitors", async () => {
    expect((await call("index.m3u8")).status).toBe(401);
    expect((await call("enc.key")).status).toBe(401);
  });

  it("hides the video from students who are not enrolled", async () => {
    readSessionToken.mockResolvedValue(outsiderToken);
    for (const f of ["index.m3u8", "enc.key", "seg00000.ts"]) expect((await call(f)).status).toBe(404);
  });

  it("serves playlist, segment and key to an enrolled student, with private caching", async () => {
    readSessionToken.mockResolvedValue(studentToken);
    const playlist = await call("index.m3u8");
    expect(playlist.status).toBe(200);
    expect(playlist.headers.get("content-type")).toBe("application/vnd.apple.mpegurl");
    expect(playlist.headers.get("cache-control")).toContain("no-store");
    expect(await (await call("seg00000.ts")).text()).toBe("segment-bytes");
    const key = await call("enc.key");
    expect(Buffer.from(await key.arrayBuffer()).toString("hex")).toBe(KEY);
    expect(key.headers.get("cache-control")).toContain("no-store");
  });

  it("serves a free-preview lesson of a published course to anonymous visitors", async () => {
    await db.lesson.update({ where: { id: lessonId }, data: { isFreePreview: true } });
    for (const f of ["index.m3u8", "seg00000.ts", "enc.key"]) expect((await call(f)).status).toBe(200);
    const key = await call("enc.key");
    expect(Buffer.from(await key.arrayBuffer()).toString("hex")).toBe(KEY);
    expect(key.headers.get("cache-control")).toContain("no-store");
  });

  it("keeps a free-preview lesson private while its course is a draft or its video is not ready", async () => {
    await db.lesson.update({ where: { id: lessonId }, data: { isFreePreview: true } });
    const courseId = (await db.module.findFirstOrThrow({ where: { lessons: { some: { id: lessonId } } } })).courseId;
    await db.course.update({ where: { id: courseId }, data: { status: "DRAFT" } });
    expect((await call("enc.key")).status).toBe(401);
    await db.course.update({ where: { id: courseId }, data: { status: "PUBLISHED" } });
    await db.video.update({ where: { id: videoId }, data: { status: "PROCESSING" } });
    expect((await call("enc.key")).status).toBe(401);
  });

  it("does not open other lessons of the course when only one is a preview", async () => {
    const other = await db.lesson.findFirstOrThrow({ where: { NOT: { id: lessonId }, module: { lessons: { some: { id: lessonId } } } } });
    const otherVideo = await db.video.create({ data: { lessonId: other.id, originalName: "b.mp4", sizeBytes: 3, keyHex: KEY, status: "READY" } });
    await db.lesson.update({ where: { id: lessonId }, data: { isFreePreview: true } });
    expect((await call("enc.key", otherVideo.id)).status).toBe(401);
  });

  it("lets an admin preview", async () => {
    readSessionToken.mockResolvedValue(adminToken);
    expect((await call("enc.key")).status).toBe(200);
  });

  it("answers 404 for traversal, unknown files and videos that are not ready", async () => {
    readSessionToken.mockResolvedValue(studentToken);
    for (const f of ["..%2Fsecret", "seg1.ts.bak", "index.m3u8x", "other.key"]) expect((await call(f)).status).toBe(404);
    expect((await call("index.m3u8", "../../etc")).status).toBe(404);
    expect((await call("seg00001.ts")).status).toBe(404);
    await db.video.update({ where: { id: videoId }, data: { status: "PROCESSING" } });
    expect((await call("enc.key")).status).toBe(404);
  });
});

describe("admin upload routes", () => {
  const body = JSON.stringify({ lessonId: "x", name: "a.mp4", size: 5 });
  const post = (headers: Record<string, string> = {}) =>
    beginVideo(new Request("http://localhost/api/admin/videos", { method: "POST", body, headers: { "Content-Type": "application/json", ...headers } }));

  it("refuses students, anonymous callers and cross-site origins", async () => {
    expect((await post()).status).toBe(403);
    readSessionToken.mockResolvedValue(studentToken);
    expect((await post()).status).toBe(403);
    readSessionToken.mockResolvedValue(adminToken);
    expect((await post({ Origin: "https://evil.example.com" })).status).toBe(403);
    const chunk = await putChunk(
      new Request(`http://localhost/api/admin/videos/${videoId}/chunk?index=0`, {
        method: "PUT",
        body: "abc",
        headers: { "Content-Length": "3", Origin: "https://evil.example.com" },
      }),
      { params: Promise.resolve({ id: videoId }) },
    );
    expect(chunk.status).toBe(403);
  });

  it("lets an admin begin an upload for a lesson", async () => {
    readSessionToken.mockResolvedValue(adminToken);
    const res = await beginVideo(
      new Request("http://localhost/api/admin/videos", {
        method: "POST",
        body: JSON.stringify({ lessonId, name: "a.mp4", size: 5 }),
        headers: { "Content-Type": "application/json" },
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ chunkBytes: 4 * 1024 * 1024 });
  });
});

describe("learner actions", () => {
  it("require a signed-in user and an enrolment", async () => {
    await expect(learnActions.completeLessonAction(lessonId)).rejects.toThrow("NEXT_REDIRECT:/login");
    readSessionToken.mockResolvedValue(outsiderToken);
    expect(await learnActions.completeLessonAction(lessonId)).toMatchObject({ ok: false, error: "learn.error.notFound" });
    expect(await learnActions.savePositionAction(lessonId, 30)).toMatchObject({ ok: false });
    expect(await learnActions.bookLiveSessionAction("nope")).toMatchObject({ ok: false });
    expect(await db.lessonProgress.count()).toBe(0);
    readSessionToken.mockResolvedValue(studentToken);
    expect(await learnActions.completeLessonAction(lessonId)).toEqual({ ok: true });
    expect(await db.lessonProgress.count()).toBe(1);
  });
});
