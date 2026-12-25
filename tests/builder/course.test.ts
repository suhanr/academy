import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getBuilderCourse, saveCourse } from "@/server/builder/course";
import { moveLesson, moveModule, newId, patchLesson, patchModule, type BuilderLesson, type BuilderModule } from "@/server/builder/model";
import { deleteCourse } from "@/server/courses/service";
import { lessonFileSize, writeLessonFile } from "@/server/files/storage";
import { makeCourse, makeUser, resetDb } from "../helpers/db";
import { load, outline, withTempVideoDir } from "./helpers";

const videoDir = withTempVideoDir();
let actorId: string;
let courseId: string;

beforeEach(async () => {
  await resetDb();
  actorId = (await makeUser({ role: "ADMIN" })).id;
  courseId = (await makeCourse({ title: "Course", lessons: 3 })).id;
});

const lesson = (title: string, over: Partial<BuilderLesson> = {}): BuilderLesson => ({ id: newId(), title, intro: "", blocks: [], isFreePreview: false, ...over });
const mod = (title: string, ...lessons: BuilderLesson[]): BuilderModule => ({ id: newId(), title, subtitle: "", lessons });
const code = (c: string) => ({ name: "CourseError", code: c });
const actions = async () => (await db.auditLog.findMany({ select: { action: true } })).map((a) => a.action).sort();

describe("getBuilderCourse", () => {
  it("returns facts, structure and what each lesson holds", async () => {
    const [a, b] = await db.lesson.findMany({ orderBy: { position: "asc" } });
    await db.lesson.update({ where: { id: a!.id }, data: { body: "Text", description: "In short", blocks: ["QUIZ"] } });
    await db.quiz.create({ data: { lessonId: b!.id, questions: { create: [{ text: "?", options: ["a", "b"], correctIndex: 0, position: 0 }] } } });
    const student = await makeUser();
    await db.lessonProgress.create({ data: { lessonId: a!.id, userId: student.id } });
    await db.lessonNote.create({ data: { lessonId: a!.id, userId: student.id, body: "x" } });
    const c = await load(courseId);
    expect(c.doc.facts).toMatchObject({ title: "Course", priceBdt: 1000, sequential: true, level: "BEGINNER" });
    expect(outline(c.doc.modules)).toEqual(["Module 1: Lesson 1, Lesson 2, Lesson 3"]);
    // Placed blocks first, then content that was never placed.
    expect(c.doc.modules[0]!.lessons.map((l) => l.blocks)).toEqual([["QUIZ", "TEXT"], ["QUIZ"], []]);
    expect(c.doc.modules[0]!.lessons.map((l) => l.intro)).toEqual(["In short", "", ""]);
    expect(c.info[a!.id]).toMatchObject({ text: true, questions: 0, students: 1, video: null });
    expect(c.info[b!.id]).toMatchObject({ text: false, questions: 1, students: 0 });
  });
  it("is null for an unknown course", async () => {
    expect(await getBuilderCourse("nope")).toBeNull();
  });
});

describe("saveCourse: structure", () => {
  it("adds, moves, renames, removes and marks lessons in one save", async () => {
    const { doc, revision } = await load(courseId);
    const [l1, l2, l3] = doc.modules[0]!.lessons;
    const next: BuilderModule[] = [
      mod("New first", l3!, lesson("Fresh", { blocks: ["VIDEO", "QUIZ"] })),
      { ...doc.modules[0]!, title: "Renamed", subtitle: "Small line", lessons: [{ ...l1!, title: "First", isFreePreview: true }] },
      mod("Empty"),
    ];
    const saved = await saveCourse(courseId, { revision, modules: next }, actorId);
    const after = await load(courseId);
    expect(after.revision).toBe(saved.revision);
    expect(after.doc.modules).toEqual(next.map((m) => ({ ...m, lessons: m.lessons })));
    expect(await db.lesson.findUnique({ where: { id: l2!.id } })).toBeNull();
    expect(await db.lesson.findMany({ where: { moduleId: next[0]!.id }, orderBy: { position: "asc" }, select: { position: true } })).toEqual([{ position: 0 }, { position: 1 }]);
    expect(await actions()).toEqual([
      "lesson.add", "lesson.delete", "lesson.previewOn", "lesson.reorder", "lesson.update", "module.add", "module.add", "module.rename",
    ]);
  });

  it("keeps a lesson's content and student work when it moves out of a module that is deleted in the same save", async () => {
    const { doc, revision } = await load(courseId);
    const keep = doc.modules[0]!.lessons[0]!;
    const student = await makeUser();
    await db.lessonProgress.create({ data: { lessonId: keep.id, userId: student.id } });
    await saveCourse(courseId, { revision, modules: [mod("Other", keep)] }, actorId);
    expect(outline((await load(courseId)).doc.modules)).toEqual(["Other: Lesson 1"]);
    expect(await db.lessonProgress.count()).toBe(1);
  });

  it("allows empty names while typing, trims them, and refuses too long ones", async () => {
    const { doc, revision } = await load(courseId);
    const id = doc.modules[0]!.lessons[0]!.id;
    const r = await saveCourse(courseId, { revision, modules: patchLesson(doc, id, { title: "  " }).modules }, actorId);
    expect((await load(courseId)).doc.modules[0]!.lessons[0]!.title).toBe("");
    await expect(saveCourse(courseId, { revision: r.revision, modules: patchLesson(doc, id, { title: "x".repeat(201) }).modules }, actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
  });

  it("refuses ids of another course, ids used twice, and malformed ids, and writes nothing", async () => {
    const other = await makeCourse({ lessons: 1 });
    const foreign = (await load(other.id)).doc.modules[0]!;
    const { doc, revision } = await load(courseId);
    const mine = doc.modules[0]!;
    const attempt = (modules: BuilderModule[]) => saveCourse(courseId, { revision, modules }, actorId);
    await expect(attempt([mine, foreign])).rejects.toMatchObject(code("INVALID_INPUT"));
    await expect(attempt([{ ...mine, lessons: [...mine.lessons, foreign.lessons[0]!] }])).rejects.toMatchObject(code("INVALID_INPUT"));
    await expect(attempt([{ ...mine, id: foreign.id }])).rejects.toMatchObject(code("INVALID_INPUT"));
    await expect(attempt([mine, mod("Twice", mine.lessons[0]!)])).rejects.toMatchObject(code("INVALID_INPUT"));
    await expect(attempt([mine, { ...mod("Bad"), id: "../../etc" }])).rejects.toMatchObject(code("INVALID_INPUT"));
    expect((await load(courseId)).revision).toBe(revision);
    expect(outline((await load(other.id)).doc.modules)).toEqual(["Module 1: Lesson 1"]);
    expect(await db.auditLog.count()).toBe(0);
  });

  it("saves a long course (12 modules, 80 lessons) after a move without rewriting every row", async () => {
    const modules = Array.from({ length: 12 }, (_, m) => mod(`M${m}`, ...Array.from({ length: m < 8 ? 7 : 6 }, (_, l) => lesson(`L${m}.${l}`))));
    const first = await saveCourse(courseId, { revision: (await load(courseId)).revision, modules }, actorId);
    const loaded = await load(courseId);
    const before = await db.lesson.findMany({ select: { id: true, updatedAt: true } });
    const moved = moveLesson(loaded.doc, modules[11]!.lessons[5]!.id, modules[0]!.id, 7);
    await saveCourse(courseId, { revision: first.revision, modules: moved.modules }, actorId);
    expect((await load(courseId)).doc).toEqual(moved);
    const after = new Map((await db.lesson.findMany({ select: { id: true, updatedAt: true } })).map((l) => [l.id, l.updatedAt.getTime()]));
    expect(before.filter((l) => after.get(l.id) !== l.updatedAt.getTime())).toHaveLength(1);
  });
});

describe("lessons from before the builder, with their text in `description`", () => {
  const row = (id: string) => db.lesson.findUniqueOrThrow({ where: { id }, select: { body: true, description: true, blocks: true } });

  it("the migration copies the description to the text; it is not shown as an introduction too", async () => {
    const [old] = await db.lesson.findMany({ orderBy: { position: "asc" } });
    await db.lesson.update({ where: { id: old!.id }, data: { description: "Long reading text " } });
    await db.$executeRawUnsafe(await readFile("prisma/migrations/20261225180000_lesson_text/migration.sql", "utf8"));
    // The original stays for the version before.
    expect(await row(old!.id)).toEqual({ body: "Long reading text ", description: "Long reading text ", blocks: [] });
    const { doc, revision, info } = await load(courseId);
    expect(info[old!.id]!.text).toBe(true);
    expect(doc.modules[0]!.lessons[0]).toMatchObject({ intro: "", blocks: ["TEXT"] });
    await saveCourse(courseId, { revision, modules: patchModule(doc, doc.modules[0]!.id, { title: "M" }).modules }, actorId);
    expect(await row(old!.id)).toEqual({ body: "Long reading text ", description: null, blocks: ["TEXT"] });
    expect((await load(courseId)).info[old!.id]!.text).toBe(true);
  });

  it.each([[["VIDEO", "TEXT"] as const], [[] as const]])("a short intro next to the blocks %j is not text, is kept, and can be edited", async (blocks) => {
    const [l] = await db.lesson.findMany({ orderBy: { position: "asc" } });
    await db.lesson.update({ where: { id: l!.id }, data: { description: "Intro", blocks: [...blocks] } });
    const { doc, revision, info } = await load(courseId);
    expect(info[l!.id]!.text).toBe(false);
    expect(doc.modules[0]!.lessons[0]).toMatchObject({ intro: "Intro", blocks });
    const saved = await saveCourse(courseId, { revision, modules: patchLesson(doc, l!.id, { title: "New name" }).modules }, actorId);
    expect(await row(l!.id)).toEqual({ body: "", description: "Intro", blocks });
    await saveCourse(courseId, { revision: saved.revision, modules: patchLesson((await load(courseId)).doc, l!.id, { intro: "" }).modules }, actorId);
    expect((await row(l!.id)).description).toBeNull();
  });
});

describe("saveCourse: facts", () => {
  it("updates only the fields that changed and audits their names", async () => {
    const { revision, doc } = await load(courseId);
    await saveCourse(courseId, { revision, facts: { ...doc.facts, priceBdt: 0, sequential: false } }, actorId);
    expect((await load(courseId)).doc.facts).toEqual({ ...doc.facts, priceBdt: 0, sequential: false });
    const [log] = await db.auditLog.findMany();
    expect(log).toMatchObject({ actorId, action: "course.update", entityId: courseId, meta: { fields: ["priceBdt", "sequential"] } });
  });
  it.each([
    ["empty title", { title: "  " }],
    ["negative price", { priceBdt: -1 }],
    ["too high price", { priceBdt: 10_000_001 }],
    ["unknown category", { category: "nope" }],
    ["unknown level", { level: "GURU" }],
    ["script address as cover", { thumbnailUrl: "javascript:alert(1)" }],
    ["photo from another site", { instructorImage: "https://evil.test/a.png" }],
    ["a field that is not a course detail", { status: "PUBLISHED" }],
    ["the address", { slug: "x" }],
  ])("refuses %s", async (_name, facts) => {
    const { revision } = await load(courseId);
    await expect(saveCourse(courseId, { revision, facts: facts as never }, actorId)).rejects.toMatchObject(code("INVALID_INPUT"));
  });
  it("reports an unknown course", async () => {
    await expect(saveCourse("c".repeat(25), { revision: 1, facts: { title: "x" } }, actorId)).rejects.toMatchObject(code("NOT_FOUND"));
  });
});

describe("saveCourse: two tabs and lost answers", () => {
  it("refuses a save that started from an older state", async () => {
    const tab = await load(courseId);
    await saveCourse(courseId, { revision: tab.revision, facts: { title: "First tab" } }, actorId);
    await expect(saveCourse(courseId, { revision: tab.revision, modules: moveModule({ ...tab.doc, modules: [...tab.doc.modules, mod("x")] }, tab.doc.modules[0]!.id, 2).modules }, actorId)).rejects.toMatchObject(code("CONFLICT"));
    expect(outline((await load(courseId)).doc.modules)).toEqual(["Module 1: Lesson 1, Lesson 2, Lesson 3"]);
  });
  it("answers a repeated save with the current revision and changes nothing", async () => {
    const { revision, doc } = await load(courseId);
    const input = { revision, facts: { title: "New" }, modules: patchModule(doc, doc.modules[0]!.id, { title: "M" }).modules };
    const first = await saveCourse(courseId, input, actorId);
    expect(first.revision).toBeGreaterThan(revision);
    expect(await saveCourse(courseId, input, actorId)).toEqual(first);
    expect(await db.auditLog.count()).toBe(2);
  });
  it("an old copy of the course is refused although the only edit in it changes nothing", async () => {
    const tab = await load(courseId);
    await saveCourse(courseId, { revision: tab.revision, facts: { description: "From the other tab" } }, actorId);
    const typed = { ...tab.doc, facts: { ...tab.doc.facts, title: `${tab.doc.facts.title} ` } };
    await expect(saveCourse(courseId, { revision: tab.revision, ...typed }, actorId)).rejects.toMatchObject(code("CONFLICT"));
  });
  it("typing that saves itself again and again is one entry in the change log", async () => {
    const save = async (title: string) => {
      const { revision, doc } = await load(courseId);
      await saveCourse(courseId, { revision, ...doc, facts: { ...doc.facts, title }, modules: patchLesson(doc, doc.modules[0]!.lessons[0]!.id, { title }).modules }, actorId);
    };
    for (const title of ["N", "Ne", "New"]) await save(title);
    const log = () => db.auditLog.findMany({ select: { action: true }, orderBy: { createdAt: "asc" } });
    expect((await log()).map((e) => e.action).sort()).toEqual(["course.update", "lesson.update"]);
    await db.auditLog.updateMany({ data: { createdAt: new Date(Date.now() - 11 * 60_000) } });
    await save("Later");
    expect(await log()).toHaveLength(4);
  });
  it("lets only one of two simultaneous saves through", async () => {
    const { revision, doc } = await load(courseId);
    const results = await Promise.allSettled(["A", "B"].map((t) => saveCourse(courseId, { revision, modules: patchModule(doc, doc.modules[0]!.id, { title: t }).modules }, actorId)));
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  });
});

describe("deleting lessons that hold something", () => {
  async function withFiles(lessonId: string) {
    const video = await db.video.create({ data: { lessonId, originalName: "v.mp4", sizeBytes: 1, keyHex: "00", status: "READY" } });
    const file = await db.lessonFile.create({ data: { lessonId, title: "f", fileName: "f.pdf", mimeType: "application/pdf", sizeBytes: 3 } });
    await writeLessonFile(file.id, Buffer.from("abc"));
    await mkdir(path.join(videoDir(), "uploads"), { recursive: true });
    await writeFile(path.join(videoDir(), "uploads", `${video.id}.part`), "x");
    return { video, file };
  }

  it("needs the trainer's yes: without it the save is a conflict and everything stays", async () => {
    const { revision, doc } = await load(courseId);
    const [l1, l2] = doc.modules[0]!.lessons;
    const student = await makeUser();
    await db.lessonProgress.create({ data: { lessonId: l1!.id, userId: student.id } });
    const without = (id: string) => [{ ...doc.modules[0]!, lessons: doc.modules[0]!.lessons.filter((l) => l.id !== id) }];
    await expect(saveCourse(courseId, { revision, modules: without(l1!.id) }, actorId)).rejects.toMatchObject(code("CONFLICT"));
    expect(await db.lesson.count()).toBe(3);
    // An empty lesson needs no question.
    const r = await saveCourse(courseId, { revision, modules: without(l2!.id) }, actorId);
    await saveCourse(courseId, { revision: r.revision, modules: [], confirmed: [l1!.id] }, actorId);
    expect(await db.lesson.count()).toBe(0);
    expect(await db.module.count()).toBe(0);
  });

  it("removes the stored video and files too", async () => {
    const { revision, doc } = await load(courseId);
    const { file } = await withFiles(doc.modules[0]!.lessons[0]!.id);
    await saveCourse(courseId, { revision, modules: [], confirmed: doc.modules[0]!.lessons.map((l) => l.id) }, actorId);
    expect(await lessonFileSize(file.id)).toBeNull();
    expect(await readdir(path.join(videoDir(), "uploads"))).toEqual([]);
  });

  it("deleting the whole course removes them as well", async () => {
    const { doc } = await load(courseId);
    const { file } = await withFiles(doc.modules[0]!.lessons[1]!.id);
    await deleteCourse(courseId, actorId);
    expect(await lessonFileSize(file.id)).toBeNull();
    expect(await readdir(path.join(videoDir(), "uploads"))).toEqual([]);
    await expect(stat(path.join(videoDir(), "uploads"))).resolves.toBeTruthy();
  });
});
