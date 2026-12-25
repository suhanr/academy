import { describe, expect, it } from "vitest";
import {
  canPublish, EMPTY_INFO, forget, isPrecious, moveLesson, moveModule, newId, patchLesson, publishProblems, stepBack,
  type BuilderModule, type CourseDoc, type LessonInfo,
} from "@/server/builder/model";

const lesson = (id: string, title = id) => ({ id, title, intro: "", blocks: [], isFreePreview: false });
const mod = (id: string, ...ids: string[]): BuilderModule => ({ id, title: id, subtitle: "", lessons: ids.map((i) => lesson(i)) });
const doc = (...modules: BuilderModule[]): CourseDoc => ({ facts: { title: "Course" } as CourseDoc["facts"], modules });
const shape = (d: CourseDoc) => d.modules.map((m) => `${m.id}:${m.lessons.map((l) => l.id).join("")}`).join(" ");
const info = (over: Partial<LessonInfo> = {}): LessonInfo => ({ ...EMPTY_INFO, ...over });

describe("moving", () => {
  const d = doc(mod("m1", "a", "b", "c"), mod("m2"), mod("m3", "d"));
  it("moves a lesson inside its module; the index is a gap counted before it is taken out", () => {
    expect(shape(moveLesson(d, "a", "m1", 3))).toBe("m1:bca m2: m3:d");
    expect(shape(moveLesson(d, "c", "m1", 0))).toBe("m1:cab m2: m3:d");
  });
  it("moves a lesson to another module, also into an empty one", () => {
    expect(shape(moveLesson(d, "b", "m2", 0))).toBe("m1:ac m2:b m3:d");
    expect(shape(moveLesson(d, "b", "m3", 1))).toBe("m1:ac m2: m3:db");
  });
  it("returns the very same document when nothing moves, so no empty undo step appears", () => {
    expect(moveLesson(d, "b", "m1", 1)).toBe(d);
    expect(moveLesson(d, "b", "m1", 2)).toBe(d);
    expect(moveLesson(d, "b", "nope", 0)).toBe(d);
    expect(moveLesson(d, "nope", "m1", 0)).toBe(d);
    expect(moveModule(d, "m1", 0)).toBe(d);
    expect(moveModule(d, "m1", 1)).toBe(d);
  });
  it("moves modules", () => {
    expect(shape(moveModule(d, "m1", 3))).toBe("m2: m3:d m1:abc");
    expect(shape(moveModule(d, "m3", 0))).toBe("m3:d m1:abc m2:");
  });
  it("keeps untouched modules identical, so their cards do not render again", () => {
    const next = patchLesson(d, "a", { title: "x" });
    expect(next.modules[1]).toBe(d.modules[1]);
    expect(next.modules[2]).toBe(d.modules[2]);
  });
});

describe("publishing", () => {
  it("lists what is missing", () => {
    const d = doc({ ...mod("m1", "a", "b", "c", "d"), lessons: [lesson("a"), lesson("b", "  "), lesson("c"), lesson("d")] });
    const p = publishProblems(d, {
      a: info({ text: true }),
      b: info({ questions: 2 }),
      c: info({ video: { status: "PROCESSING", name: "x", durationSec: null, error: null } }),
    });
    expect(p).toEqual({ noName: false, noLessons: false, unnamed: ["b"], empty: ["d"], processing: ["c"] });
    expect(canPublish(p)).toBe(false);
  });
  it("a failed or half-sent video is not content; a ready one is", () => {
    const d = doc(mod("m1", "a"));
    const video = (status: "READY" | "FAILED" | "UPLOADING") => ({ a: info({ video: { status, name: "x", durationSec: 1, error: null } }) });
    expect(publishProblems(d, video("FAILED")).empty).toEqual(["a"]);
    expect(publishProblems(d, video("UPLOADING")).empty).toEqual(["a"]);
    expect(canPublish(publishProblems(d, video("READY")))).toBe(true);
  });
  it("needs a name and at least one lesson", () => {
    const p = publishProblems({ facts: { title: " " }, modules: [mod("m1")] }, {});
    expect(p.noName && p.noLessons).toBe(true);
    expect(canPublish(p)).toBe(false);
  });
});

describe("undo", () => {
  it("does not bring back a lesson that was deleted for good", () => {
    expect(shape(forget(doc(mod("m1", "a", "b")), { lessons: new Set(["a"]) }))).toBe("m1:b");
  });
  it("forgetting a module keeps lessons that lived in it earlier and still exist", () => {
    expect(shape(forget(doc(mod("m1", "a"), mod("m2", "b", "c")), { lessons: new Set(["b"]), moduleId: "m2" }))).toBe("m1:ac");
    expect(shape(forget(doc(mod("m1", "a")), { lessons: new Set(["a"]), moduleId: "m1" }))).toBe("");
  });
  it("undoing 'add lesson' keeps the lesson once it has content", () => {
    const before = doc(mod("m1", "a"));
    const now = doc(mod("m1", "a", "b"), mod("m2", "c"));
    expect(shape(stepBack(before, now, () => false))).toBe("m1:a");
    expect(shape(stepBack(before, now, () => true))).toBe("m1:ab m2:c");
  });
  it("undoing 'add a video' keeps the video's place once something is in it", () => {
    const now = patchLesson(patchLesson(doc(mod("m1", "a")), "a", { blocks: ["VIDEO"] }), "a", { title: "New" });
    const blocks = (holds: (id: string, kind?: string) => boolean) => stepBack(doc(mod("m1", "a")), now, holds).modules[0]!.lessons[0]!.blocks;
    expect(blocks(() => false)).toEqual([]);
    expect(blocks((_, kind) => kind === "VIDEO")).toEqual(["VIDEO"]);
  });
  it("forgetting a block takes it out of the earlier steps", () => {
    const before = patchLesson(doc(mod("m1", "a", "b")), "a", { blocks: ["VIDEO", "QUIZ"] });
    const after = forget(before, { block: { lessonId: "a", kind: "QUIZ" } });
    expect(after.modules[0]!.lessons.map((l) => l.blocks)).toEqual([["VIDEO"], []]);
  });
  it("knows what cannot be brought back", () => {
    expect(isPrecious(undefined)).toBe(false);
    expect(isPrecious(info())).toBe(false);
    expect(isPrecious(info({ students: 1 }))).toBe(true);
    expect(isPrecious(info({ files: 1 }))).toBe(true);
  });
});

it("makes ids the file system and the database accept", () => {
  const ids = Array.from({ length: 200 }, newId);
  expect(new Set(ids).size).toBe(200);
  for (const id of ids) expect(id).toMatch(/^c[a-z0-9]{24}$/);
});
