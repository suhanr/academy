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
import { POST, PUT } from "@/app/api/stream/grant/route";
import { maskKey } from "@/lib/video-key";
import { PUT as putChunk } from "@/app/api/admin/videos/[id]/chunk/route";
import { POST as beginVideo } from "@/app/api/admin/videos/route";
import * as learnActions from "@/server/learning/actions";
import { createSession, getSessionUser } from "@/server/auth/session";
import { COOL_OFF_MS, GRANT_TTL_MS, issueGrant, removeOldGrants, renewGrant } from "@/server/video/grants";
import { hlsDir } from "@/server/video/storage";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

let dir: string;
let videoId: string;
let lessonId: string;
let adminToken: string;
let studentToken: string;
let outsiderToken: string;

const KEY = "00112233445566778899aabbccddeeff"; // fake test key

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1";

function call(file: string, grant = "", id = videoId, ip = "203.0.113.7") {
  const url = `http://localhost/api/stream/${id}/${file}${grant ? `?g=${grant}` : ""}`;
  return GET(new Request(url, { headers: { "x-forwarded-for": ip } }), { params: Promise.resolve({ videoId: id, file }) });
}

type Ask = Partial<{ lessonId: string; native: boolean; takeOver: boolean }>;
function ask(over: Ask = {}, headers: Record<string, string> = {}) {
  const body = JSON.stringify({ lessonId, native: false, takeOver: true, ...over });
  return POST(new Request("http://localhost/api/stream/grant", { method: "POST", body, headers: { "Content-Type": "application/json", ...headers } }));
}
async function grant(over: Ask = {}, headers: Record<string, string> = {}): Promise<string> {
  const res = await ask(over, headers);
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}
function renew(token: string) {
  return PUT(new Request("http://localhost/api/stream/grant", { method: "PUT", body: JSON.stringify({ token }), headers: { "Content-Type": "application/json" } }));
}
const as = (token: string | undefined) => readSessionToken.mockResolvedValue(token);
const why = async (res: Response) => ((await res.json()) as { error: string }).error;
const hex = async (res: Response) => Buffer.from(await res.arrayBuffer()).toString("hex");
const userOf = async (sessionToken: string) => ({ user: await getSessionUser(sessionToken), sessionToken });

const PLAYLIST = '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="enc.key",IV=0x00000000000000000000000000000000\n#EXTINF:6.000000,\nseg00000.ts\n#EXTINF:6.000000,\nseg00001.ts\n#EXT-X-ENDLIST\n';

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
  await writeFile(path.join(hlsDir(videoId), "index.m3u8"), PLAYLIST);
  await writeFile(path.join(hlsDir(videoId), "seg00000.ts"), "segment-bytes");
  readSessionToken.mockResolvedValue(undefined);
});

describe("asking for a grant", () => {
  it("gives one to an enrolled student and an admin, and stores only its hash", async () => {
    as(studentToken);
    const res = await ask();
    expect(res.headers.get("cache-control")).toBe("no-store");
    const data = (await res.json()) as { token: string; videoId: string; ttlSec: number; beatSec: number };
    expect(data).toMatchObject({ videoId, ttlSec: GRANT_TTL_MS / 1000 });
    expect(data.beatSec).toBeLessThan(data.ttlSec / 3);
    const row = await db.playbackGrant.findFirstOrThrow();
    expect(JSON.stringify(row)).not.toContain(data.token);
    expect(row.sessionHash).toMatch(/^[0-9a-f]{64}$/);
    as(adminToken);
    expect((await ask()).status).toBe(200);
  });

  it("refuses anonymous visitors, students who are not enrolled, unknown lessons and other sites", async () => {
    expect(await why(await ask())).toBe("login");
    expect(await why(await ask({ lessonId: "nope" }))).toBe("login");
    as(outsiderToken);
    expect((await ask()).status).toBe(404);
    expect((await ask({ lessonId: "nope" })).status).toBe(404);
    as(studentToken);
    expect((await ask({}, { Origin: "https://evil.example.com" })).status).toBe(403);
    expect((await ask({ lessonId: 5 as unknown as string })).status).toBe(400);
    expect(await db.playbackGrant.count()).toBe(0);
  });

  it("refuses once the enrolment ended, and ends the running grant at its next renewal", async () => {
    as(studentToken);
    const token = await grant();
    await db.enrollment.deleteMany();
    expect((await call("seg00000.ts", token)).status).toBe(403);
    expect(await why(await renew(token))).toBe("none");
    expect((await db.playbackGrant.findFirstOrThrow()).revokedFor).toBe("ENDED");
    expect(await why(await ask())).toBe("none");
  });

  it("says when the video is still being prepared", async () => {
    as(studentToken);
    await db.video.update({ where: { id: videoId }, data: { status: "PROCESSING" } });
    expect(await why(await ask())).toBe("preparing");
  });

  it("lets anyone play a free-preview lesson of a published course, and only that one", async () => {
    const other = await db.lesson.findFirstOrThrow({ where: { NOT: { id: lessonId }, module: { lessons: { some: { id: lessonId } } } } });
    const otherVideo = await db.video.create({ data: { lessonId: other.id, originalName: "b.mp4", sizeBytes: 3, keyHex: KEY, status: "READY" } });
    await db.lesson.update({ where: { id: lessonId }, data: { isFreePreview: true } });
    const token = await grant();
    for (const f of ["index.m3u8", "seg00000.ts", "enc.key"]) expect((await call(f, token)).status).toBe(200);
    expect((await renew(token)).status).toBe(200);
    expect(await why(await ask({ lessonId: other.id }))).toBe("login");
    expect((await call("enc.key", token, otherVideo.id)).status).toBe(403);
    // Two visitors do not disturb each other.
    const second = await grant();
    expect((await call("seg00000.ts", token)).status).toBe(200);
    expect((await call("seg00000.ts", second)).status).toBe(200);
    // Signed in but not enrolled is a visitor too.
    as(outsiderToken);
    expect((await call("seg00000.ts", await grant())).status).toBe(200);

    await db.course.updateMany({ data: { status: "DRAFT" } });
    expect((await call("enc.key", token)).status).toBe(403);
    as(undefined);
    expect(await why(await ask())).toBe("login");
  });
});

describe("one account, one player", () => {
  it("stops the older player when a newer one starts, and lets it take the place back", async () => {
    as(studentToken);
    const first = await grant();
    const second = await grant();
    expect((await call("seg00000.ts", first)).status).toBe(403);
    expect(await why(await renew(first))).toBe("elsewhere");
    expect((await call("seg00000.ts", second)).status).toBe(200);
    const third = await grant();
    expect(await why(await renew(second))).toBe("elsewhere");
    expect((await renew(third)).status).toBe(200);
  });

  it("keeps only one grant when two players start at the same moment", async () => {
    as(studentToken);
    await Promise.all([grant(), grant(), grant()]);
    expect(await db.playbackGrant.count({ where: { revokedAt: null } })).toBe(1);
  });

  it("does not let a player that woke up by itself push away the one that plays now", async () => {
    const student = await userOf(studentToken);
    const input = { ...student, lessonId, native: false, ip: "203.0.113.7" };
    const t0 = new Date();
    const later = (min: number) => new Date(t0.getTime() + min * 60_000);
    const laptop = await issueGrant({ ...input, takeOver: true }, t0);
    if (!laptop.ok) throw new Error("no grant");
    // The laptop slept; nobody else plays: it goes on by itself.
    expect(await renewGrant(laptop.token, student, later(60))).toMatchObject({ why: "expired" });
    const again = await issueGrant({ ...input, takeOver: false }, later(60));
    expect(again.ok).toBe(true);
    // It slept again and meanwhile the phone started.
    const phone = await issueGrant({ ...input, takeOver: true }, later(120));
    expect(phone.ok).toBe(true);
    expect(await renewGrant((again as { token: string }).token, student, later(121))).toMatchObject({ why: "elsewhere" });
    expect(await issueGrant({ ...input, takeOver: false }, later(121))).toMatchObject({ ok: false, why: "elsewhere" });
  });

  it("does not apply to admins", async () => {
    as(adminToken);
    const first = await grant();
    await grant();
    expect((await call("seg00000.ts", first)).status).toBe(200);
  });
});

describe("GET /api/stream", () => {
  it("answers 403 without a grant, with a made-up one, and once it expired", async () => {
    as(studentToken);
    const token = await grant();
    for (const f of ["index.m3u8", "enc.key", "seg00000.ts"]) {
      expect((await call(f)).status).toBe(403);
      expect((await call(f, "m_nonsense")).status).toBe(403);
      expect((await call(f, token)).status).toBe(200);
    }
    await db.playbackGrant.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    for (const f of ["index.m3u8", "enc.key", "seg00000.ts"]) expect((await call(f, token)).status).toBe(403);
    expect(await why(await renew(token))).toBe("expired");
  });

  it("binds a grant to the browser it was given to", async () => {
    as(studentToken);
    const token = await grant();
    const student = await db.playbackGrant.findFirstOrThrow({ select: { userId: true } });
    const secondDevice = await createSession(student.userId!);
    for (const session of [undefined, outsiderToken, adminToken, secondDevice]) {
      as(session);
      expect((await call("index.m3u8", token)).status).toBe(403);
      expect(await why(await renew(token))).toBe("expired");
    }
    // Signing out ends it as well.
    await db.session.deleteMany({ where: { userId: student.userId! } });
    as(studentToken);
    expect((await call("index.m3u8", token)).status).toBe(403);
  });

  it("writes the grant into every address of the playlist", async () => {
    as(studentToken);
    const token = await grant();
    const res = await call("index.m3u8", token);
    expect(res.headers.get("content-type")).toBe("application/vnd.apple.mpegurl");
    expect(res.headers.get("cache-control")).toContain("no-store");
    const text = await res.text();
    expect(text).toContain(`URI="enc.key?g=${token}",IV=`);
    expect(text).toContain(`\nseg00000.ts?g=${token}\n`);
    expect(text).toContain(`\nseg00001.ts?g=${token}\n`);
    expect(text).toContain("#EXTINF:6.000000,\n");
    const segment = await call("seg00000.ts", token);
    expect(segment.headers.get("cache-control")).toContain("private");
    expect(await segment.text()).toBe("segment-bytes");
  });

  it("masks the key with the token; only an iPhone's own player gets the real one", async () => {
    as(studentToken);
    const token = await grant();
    const res = await call("enc.key", token);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const masked = new Uint8Array(await res.arrayBuffer());
    expect(masked).toHaveLength(16);
    expect(Buffer.from(masked).toString("hex")).not.toBe(KEY);
    expect(Buffer.from(await maskKey(masked, token)).toString("hex")).toBe(KEY);

    expect((await ask({ native: true })).status).toBe(400);
    const native = await grant({ native: true }, { "User-Agent": IPHONE });
    expect(await hex(await call("enc.key", native))).toBe(KEY);
    expect((await call("enc.key", native.replace(/^n/, "m"))).status).toBe(403);
    expect((await call("enc.key", token.replace(/^m/, "n"))).status).toBe(403);
  });

  it("answers 404 for traversal and unknown files, 403 for other videos and ones not ready", async () => {
    as(studentToken);
    const token = await grant();
    for (const f of ["..%2Fsecret", "seg1.ts.bak", "index.m3u8x", "other.key"]) expect((await call(f, token)).status).toBe(404);
    expect((await call("index.m3u8", token, "../../etc")).status).toBe(404);
    expect((await call("seg00001.ts", token)).status).toBe(404);
    expect((await call("index.m3u8", token, "a".repeat(25))).status).toBe(403);
    await db.video.update({ where: { id: videoId }, data: { status: "PROCESSING" } });
    expect((await call("enc.key", token)).status).toBe(403);
  });
});

describe("downloading", () => {
  const segment = (i: number) => `seg${String(i).padStart(5, "0")}.ts`;
  async function hundredSegments() {
    await Promise.all(Array.from({ length: 100 }, (_, i) => writeFile(path.join(hlsDir(videoId), segment(i)), "x")));
  }
  async function grab(token: string, ip?: string) {
    const statuses: number[] = [];
    for (let i = 0; i < 100; i++) statuses.push((await call(segment(i), token, videoId, ip)).status);
    return (s: number) => statuses.filter((x) => x === s).length;
  }

  it("cuts a student off, tells the owner once and keeps the video closed for a while", async () => {
    await hundredSegments();
    as(studentToken);
    const token = await grant();
    const count = await grab(token);
    expect(count(200)).toBeLessThan(20);
    expect(count(429)).toBeLessThan(20);
    expect(count(403)).toBeGreaterThan(60);

    const events = await db.securityEvent.findMany();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "FAST_DOWNLOAD", ip: "203.0.113.7", meta: { videoId, lessonId, lessonTitle: "Lesson 1" } });
    expect(events[0]!.userId).not.toBeNull();

    expect(await why(await renew(token))).toBe("tooFast");
    const again = await ask();
    expect(again.status).toBe(429);
    expect(Number(again.headers.get("retry-after"))).toBeGreaterThan(COOL_OFF_MS / 1000 - 60);
    const student = await userOf(studentToken);
    const after = await issueGrant({ ...student, lessonId, native: false, takeOver: true, ip: "x" }, new Date(Date.now() + COOL_OFF_MS + 1000));
    expect(after.ok).toBe(true);
  });

  it("does not start over with a new grant", async () => {
    await hundredSegments();
    as(studentToken);
    let served = 0;
    let refused = 0;
    for (let i = 0; i < 35; i++) {
      const res = await ask();
      if (res.status !== 200) refused += 1;
      else if ((await call(segment(i), ((await res.json()) as { token: string }).token)).status === 200) served += 1;
    }
    expect(served).toBeLessThan(20);
    expect(refused).toBeGreaterThan(0);
  });

  it("only slows a visitor of a free lesson down", async () => {
    await hundredSegments();
    await db.lesson.update({ where: { id: lessonId }, data: { isFreePreview: true } });
    const token = await grant();
    const count = await grab(token, "198.51.100.9");
    expect(count(200)).toBeLessThan(20);
    expect(count(429)).toBeGreaterThan(80);
    expect(await db.securityEvent.count()).toBe(0);
    // Somebody else behind the same address still watches.
    expect((await call(segment(0), await grant(), videoId, "198.51.100.9")).status).toBe(200);
  });

  it("removes grants that ended a day ago", async () => {
    as(studentToken);
    await grant();
    await grant();
    await db.playbackGrant.updateMany({ where: { NOT: { revokedAt: null } }, data: { expiresAt: new Date(Date.now() - 25 * 3600_000) } });
    expect(await removeOldGrants()).toBe(1);
    expect(await db.playbackGrant.count()).toBe(1);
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
