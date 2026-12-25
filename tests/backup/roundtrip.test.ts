import { mkdir, mkdtemp, readdir, readFile, rm, truncate, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { OPEN_DOORS, restoreBackup } from "@/server/backup/restore";
import { openBackup, setBackupPassword, startBackup } from "@/server/backup/service";
import { listTables } from "@/server/backup/tables";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

const PASSWORD = "তিনটা লাল ঘুড়ি উড়ছে";
const databaseUrl = process.env.DATABASE_URL as string;
let client: Client;
let root: string;
let target: string;

beforeAll(async () => {
  client = new Client({ connectionString: databaseUrl });
  await client.connect();
});
afterAll(() => client.end());

beforeEach(async () => {
  await resetDb();
  root = await mkdtemp(path.join(os.tmpdir(), "backup-src-"));
  target = await mkdtemp(path.join(os.tmpdir(), "backup-dst-"));
  vi.stubEnv("VIDEO_DIR", root);
  return async () => {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
    await rm(target, { recursive: true, force: true });
  };
});

/** Every row of every table as PostgreSQL writes it. */
async function everything(): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const { name } of await listTables(client)) {
    out[name] = (await client.query<{ row: string }>(`SELECT t::text AS row FROM "${name}" t ORDER BY 1`)).rows.map((r) => r.row);
  }
  return out;
}

const NASTY = 'কমনসেন্স দিয়ে "এআই"\n\\N \\ \t {a,b} NULL \' ; -- 🙂 ৳১,৫০০';

async function fill(): Promise<void> {
  const user = await makeUser({ name: "মোঃ সুহানুর রহমান", email: "boss@example.com", role: "ADMIN" });
  await db.user.update({ where: { id: user.id }, data: { totpSecret: "ABC", totpEnabledAt: new Date("2026-12-25T01:02:03.456Z"), totpLastStep: 59_000_000, recoveryCodes: ["a,b", '{"x"}', "NULL", ""] } });
  const course = await makeCourse({ lessons: 3, title: NASTY });
  const [lesson, second] = await db.lesson.findMany({ orderBy: { position: "asc" } });
  await db.lesson.update({ where: { id: lesson.id }, data: { body: NASTY.repeat(500), blocks: ["VIDEO", "TEXT", "PRACTICE"], description: "" } });
  await db.practice.create({ data: { lessonId: lesson.id, kind: "SORT", title: "সাজান", data: { items: ["ক", 'খ"', { deep: [1, 2.5, null, true] }], big: 9007199254740991, none: null } } });
  await db.media.create({ data: { title: NASTY, fileName: "a.png", mimeType: "image/png", sizeBytes: 9_223_372_036_854_775_807n } });
  await db.learningDay.create({ data: { userId: user.id, day: new Date("2026-02-28"), seconds: 3 } });
  const card = await db.flashcard.create({ data: { courseId: course.id, front: "?", back: "!", position: 1 } });
  await db.cardReview.create({ data: { userId: user.id, cardId: card.id, ease: 2.1 + 0.2, dueAt: new Date("1999-12-31T23:59:59.999Z") } });
  const quiz = await db.quiz.create({ data: { lessonId: second.id, questions: { create: { text: "১+১?", options: ["১", "২", "a,b", '"'], correctIndex: 1, position: 1 } } } });
  await db.quizAttempt.create({ data: { userId: user.id, quizId: quiz.id, scorePercent: 100, passed: true, answers: [1] } });
  await db.order.create({ data: { userId: user.id, courseId: course.id, amountBdt: 1500, gateway: "manual", status: "PAID" } });
  await db.securityEvent.create({ data: { kind: "NEW_DEVICE", userId: user.id, meta: { device: "Chrome · Windows" } } });
  const expiresAt = new Date("2099-01-01");
  const video = await db.video.create({ data: { lessonId: lesson.id, status: "READY", originalName: "a.mp4", sizeBytes: 1, keyHex: "00" } });
  await db.session.create({ data: { userId: user.id, tokenHash: "s", expiresAt } });
  await db.loginChallenge.create({ data: { userId: user.id, tokenHash: "c", expiresAt } });
  await db.emailToken.create({ data: { userId: user.id, type: "RESET", tokenHash: "e", expiresAt } });
  await db.playbackGrant.create({ data: { userId: user.id, videoId: video.id, tokenHash: "g", expiresAt } });
  // More rows than one record holds.
  await db.auditLog.createMany({ data: Array.from({ length: 503 }, (_, i) => ({ action: "course.update", entityType: "Course", entityId: `c${i}`, meta: i % 2 ? { fields: ["title"] } : undefined })) });
}

async function makeOne(): Promise<string> {
  await setBackupPassword(PASSWORD, "admin");
  const { id, done } = await startBackup("admin");
  await done;
  const run = await db.backupRun.findUniqueOrThrow({ where: { id } });
  expect(run.error).toBeNull();
  const copy = path.join(target, "copy.backup");
  const opened = await openBackup(id);
  if (!opened) throw new Error("no backup file");
  await writeFile(copy, opened.stream);
  expect((await readFile(copy)).length).toBe(Number(run.sizeBytes));
  return copy;
}

describe("backup and restore", () => {
  it("lists every table, parents before the tables that point at them", async () => {
    const order = (await listTables(client)).map((t) => t.name);
    const { rows } = await client.query<{ name: string }>("SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'");
    expect([...order].sort()).toEqual(rows.map((r) => r.name).sort());
    const { rows: links } = await client.query<{ child: string; parent: string }>(
      "SELECT c.relname AS child, p.relname AS parent FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_class p ON p.oid = k.confrelid WHERE k.contype = 'f'",
    );
    expect(links.length).toBeGreaterThan(30);
    for (const { child, parent } of links) expect(order.indexOf(parent), `${child} -> ${parent}`).toBeLessThan(order.indexOf(child));
  });

  it("brings back every row and file exactly", async () => {
    await fill();
    await mkdir(path.join(root, "media"));
    await mkdir(path.join(root, "files"));
    await mkdir(path.join(root, "hls"));
    const picture = randomBytes(700_001);
    await writeFile(path.join(root, "media", "clabcdefghijklmnopqrstuvw"), picture);
    await writeFile(path.join(root, "media", "clabcdefghijklmnopqrstuvw.sprite"), "sprite");
    await writeFile(path.join(root, "media", "clabcdefghijklmnopqrstuvw.part"), "half an upload");
    await writeFile(path.join(root, "files", "clfile0000000000000000000"), "");
    await writeFile(path.join(root, "hls", "video"), "too big for a backup");
    const file = await makeOne();
    // What the snapshot saw: this very run was still open.
    await db.backupRun.updateMany({ data: { finishedAt: null, fileName: null, sizeBytes: null } });
    const before = await everything();
    expect(before.Media[0]).toContain("9223372036854775807");

    await resetDb();
    const result = await restoreBackup({ file, password: PASSWORD, databaseUrl, videoDir: target });
    const after = await everything();
    // Everything is back except what lets somebody in without a password.
    for (const table of OPEN_DOORS) {
      expect(before[table].length, table).toBeGreaterThan(0);
      expect(after[table], table).toEqual([]);
    }
    expect({ ...after, ...Object.fromEntries(OPEN_DOORS.map((t) => [t, before[t]])) }).toEqual(before);
    expect(result.files).toBe(3);
    expect(result.rows).toBe(Object.values(before).flat().length);
    expect((await readFile(path.join(target, "media", "clabcdefghijklmnopqrstuvw"))).equals(picture)).toBe(true);
    expect((await readdir(path.join(target, "media"))).sort()).toEqual(["clabcdefghijklmnopqrstuvw", "clabcdefghijklmnopqrstuvw.sprite"]);
    expect((await readFile(path.join(target, "files", "clfile0000000000000000000"))).length).toBe(0);
    expect((await readdir(target)).sort()).toEqual(["copy.backup", "files", "media"]);
    // The application reads the restored rows.
    expect((await db.user.findUniqueOrThrow({ where: { email: "boss@example.com" } })).recoveryCodes).toEqual(["a,b", '{"x"}', "NULL", ""]);
    expect((await db.practice.findFirstOrThrow()).data).toEqual({ items: ["ক", 'খ"', { deep: [1, 2.5, null, true] }], big: 9007199254740991, none: null });
  }, 60_000);

  it("refuses a database that holds data, unless it is told to replace it", async () => {
    await makeUser({ email: "old@example.com" });
    const file = await makeOne();
    await resetDb();
    await makeUser({ email: "new@example.com" });
    const before = await everything();
    await expect(restoreBackup({ file, password: PASSWORD, databaseUrl, videoDir: target })).rejects.toMatchObject({ code: "NOT_EMPTY" });
    expect(await everything()).toEqual(before);
    await restoreBackup({ file, password: PASSWORD, databaseUrl, videoDir: target, overwrite: true });
    expect((await db.user.findMany({ select: { email: true } })).map((u) => u.email)).toEqual(["old@example.com"]);
  }, 60_000);

  it("changes nothing with a wrong password, a cut or a changed file", async () => {
    await fill();
    await mkdir(path.join(root, "media"));
    await writeFile(path.join(root, "media", "clabcdefghijklmnopqrstuvw"), randomBytes(300_000));
    const file = await makeOne();
    await resetDb();
    await expect(restoreBackup({ file, password: "অন্য একটা পাসওয়ার্ড", databaseUrl, videoDir: target })).rejects.toMatchObject({ code: "WRONG_PASSWORD" });
    const whole = await readFile(file);
    const changed = Buffer.from(whole);
    changed[changed.length - 1000] ^= 1;
    await writeFile(file, changed);
    await expect(restoreBackup({ file, password: PASSWORD, databaseUrl, videoDir: target })).rejects.toMatchObject({ code: "DAMAGED" });
    await writeFile(file, whole);
    await truncate(file, whole.length - 70_000);
    await expect(restoreBackup({ file, password: PASSWORD, databaseUrl, videoDir: target, overwrite: true })).rejects.toMatchObject({ code: "DAMAGED" });
    expect(Object.values(await everything()).flat()).toEqual([]);
    expect(await readdir(target)).toEqual(["copy.backup"]);
  }, 60_000);

  it("refuses a database that is older than the backup", async () => {
    await makeUser();
    await client.query(`INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at) VALUES ('future', 'x', '29991231_future', now())`);
    let file: string;
    try {
      file = await makeOne();
    } finally {
      await client.query(`DELETE FROM "_prisma_migrations" WHERE id = 'future'`);
    }
    await resetDb();
    await expect(restoreBackup({ file, password: PASSWORD, databaseUrl, videoDir: target })).rejects.toMatchObject({ code: "SCHEMA", message: expect.stringContaining("29991231_future") });
  }, 60_000);
});
