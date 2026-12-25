import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const readSessionToken = vi.fn<() => Promise<string | undefined>>();
vi.mock("@/server/auth/cookies", () => ({ readSessionToken: () => readSessionToken() }));

import { GET } from "@/app/api/lesson-files/[id]/route";
import { db } from "@/lib/db";
import { createSession } from "@/server/auth/session";
import { removeLessonFileData, writeLessonFile } from "@/server/files/storage";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let dir: string;
let studentToken: string;
let adminToken: string;
let outsiderToken: string;
let lessonIds: string[];

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "academy-files-"));
  process.env.VIDEO_DIR = dir;
});
afterAll(() => rm(dir, { recursive: true, force: true }));

beforeEach(async () => {
  await resetDb();
  const student = await makeUser();
  studentToken = await createSession(student.id);
  outsiderToken = await createSession((await makeUser()).id);
  adminToken = await createSession((await makeUser({ role: "ADMIN" })).id);
  const course = await makeCourse({ status: "PUBLISHED", lessons: 2 });
  await db.enrollment.create({ data: { userId: student.id, courseId: course.id, source: "ADMIN" } });
  lessonIds = (await db.lesson.findMany({ orderBy: { position: "asc" }, select: { id: true } })).map((l) => l.id);
  readSessionToken.mockImplementation(async () => studentToken);
});

async function file(fileName: string, lesson = 0, mimeType = "text/html") {
  const row = await db.lessonFile.create({ data: { lessonId: lessonIds[lesson]!, title: "t", fileName, mimeType, sizeBytes: 5 } });
  await writeLessonFile(row.id, Buffer.from("hello"));
  return row.id;
}
const get = (id: string) => GET(new Request(`http://localhost/api/lesson-files/${id}`), { params: Promise.resolve({ id }) });

describe("GET /api/lesson-files/[id]", () => {
  it("sends the file as a download, never as a page of this site", async () => {
    const res = await get(await file("খাতা ১.pdf"));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("hello");
    // the type comes from the allowed list, not from the stored one
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-length")).toBe("5");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("content-disposition")).toBe(`attachment; filename="file.pdf"; filename*=UTF-8''${encodeURIComponent("খাতা ১.pdf")}`);
  });

  it("cleans names that could break the header or trick the reader", async () => {
    const cd = (await get(await file('../a"b\r\nX: 1\u202Efdp.exe'))).headers.get("content-disposition")!;
    expect(cd).not.toMatch(/[\r\n]/);
    expect(cd).toBe(`attachment; filename=".._a_b_X: 1fdp.exe"; filename*=UTF-8''.._a_b_X%3A%201fdp.exe`);
    const html = await get(await file("page.html"));
    expect(html.headers.get("content-type")).toBe("application/octet-stream");
    expect((await get(await file("Notes (1)'s.txt"))).headers.get("content-disposition")).toBe(`attachment; filename="Notes (1)'s.txt"; filename*=UTF-8''Notes%20%281%29%27s.txt`);
  });

  it("asks for a login and access to an open lesson", async () => {
    const open = await file("a.pdf");
    const locked = await file("b.pdf", 1);
    expect((await get(locked)).status).toBe(404);
    readSessionToken.mockImplementation(async () => outsiderToken);
    expect((await get(open)).status).toBe(404);
    readSessionToken.mockImplementation(async () => undefined);
    expect((await get(open)).status).toBe(401);
    readSessionToken.mockImplementation(async () => adminToken);
    expect((await get(locked)).status).toBe(200);
  });

  it("keeps the files of a finished lesson available", async () => {
    const id = await file("b.pdf", 1);
    const { userId } = await db.enrollment.findFirstOrThrow();
    await db.lessonProgress.create({ data: { userId, lessonId: lessonIds[1]!, completedAt: new Date() } });
    expect((await get(id)).status).toBe(200);
  });

  it("answers 404 for unknown ids and lost files", async () => {
    expect((await get("nope")).status).toBe(404);
    expect((await get("x".repeat(500))).status).toBe(404);
    const id = await file("a.pdf");
    await removeLessonFileData(id);
    expect((await get(id)).status).toBe(404);
  });
});
