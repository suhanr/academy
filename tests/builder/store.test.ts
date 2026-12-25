import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BuilderStore, type BuilderApi } from "@/components/admin/builder/store";
import type { LessonData } from "@/server/builder/content";
import type { SaveCourseInput } from "@/server/builder/course";
import { EMPTY_INFO, moveLesson, patchLesson, type BuilderCourse, type CourseDoc } from "@/server/builder/model";

const lesson = (id: string) => ({ id, title: id, intro: "", blocks: [], isFreePreview: false });
const doc: CourseDoc = {
  facts: { title: "Course", summary: "", priceBdt: 0 } as unknown as CourseDoc["facts"],
  modules: [
    { id: "m1", title: "m1", subtitle: "", lessons: [lesson("a"), lesson("b")] },
    { id: "m2", title: "m2", subtitle: "", lessons: [] },
  ],
};
const course: BuilderCourse = { id: "c1", slug: "c", status: "DRAFT", revision: 1, enrolled: 0, coverTheme: 0, doc, info: { a: EMPTY_INFO, b: { ...EMPTY_INFO, text: true } } };
const data: LessonData = { text: { version: "v0", data: "" }, quiz: { version: "q0", data: null }, practice: { version: "p0", data: null }, files: [], live: [] };

/** A server that remembers what it was asked. Answers can be scripted per call. */
function fakeServer() {
  const calls: SaveCourseInput[] = [];
  const texts: Array<[version: string, text: unknown]> = [];
  const script: Array<"lost" | "conflict" | "busy" | "invalid" | Promise<void>> = [];
  let revision = 1;
  let text = 0;
  async function answer<T>(ok: () => T) {
    const s = script.shift();
    if (s === "lost") throw new Error("Failed to fetch");
    if (s === "conflict") return { ok: false as const, error: "builder.error.conflict" as const };
    if (s === "busy") return { ok: false as const, error: "error.busy" as const };
    if (s === "invalid") return { ok: false as const, error: "admin.error.invalidInput" as const };
    if (s) await s;
    return ok();
  }
  const api: BuilderApi = {
    saveCourse: (_id, input) => {
      calls.push(input);
      return answer(() => ({ ok: true as const, revision: (revision += 1) }));
    },
    saveContent: (_id, version, input) => {
      texts.push([version, input.data]);
      return answer(() => ({ ok: true as const, version: `v${(text += 1)}` }));
    },
    loadLesson: async () => ({ ok: true, lesson: data }),
    loadCourse: async () => ({ ok: true, course: { ...course, revision: 50, doc: { ...doc, facts: { ...doc.facts, title: "From server" } } } }),
  };
  return { api, calls, texts, script };
}

const shape = (d: CourseDoc) => d.modules.map((m) => m.lessons.map((l) => l.id).join("")).join("|");
const typed = (s: BuilderStore, title: string) => s.change(patchLesson(s.doc, "a", { title }), "title:a");

let server: ReturnType<typeof fakeServer>;
let store: BuilderStore;
beforeEach(() => {
  vi.useFakeTimers();
  server = fakeServer();
  store = new BuilderStore(course, server.api);
});
afterEach(() => vi.useRealTimers());

describe("saving by itself", () => {
  it("waits for a pause in the typing, then sends the last state once", async () => {
    for (const t of ["H", "He", "Hel"]) {
      typed(store, t);
      await vi.advanceTimersByTimeAsync(200);
    }
    expect(store.state.save).toBe("saving");
    expect(server.calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(600);
    expect(server.calls).toHaveLength(1);
    expect(server.calls[0]).toMatchObject({ revision: 1, modules: [{ lessons: [{ title: "Hel" }, {}] }, {}] });
    expect(server.calls[0]!.facts).toBeUndefined();
    expect(store.state.save).toBe("saved");
    expect(store.hasUnsaved()).toBe(false);
  });

  it("saves in between when the typing never stops", async () => {
    for (let i = 0; i < 50; i++) {
      typed(store, `text ${i}`);
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(server.calls.length).toBeGreaterThanOrEqual(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.calls.at(-1)!.modules![0]!.lessons[0]!.title).toBe("text 49");
  });

  it("keeps one request on its way and starts the next from its revision", async () => {
    let free = () => {};
    server.script.push(new Promise<void>((r) => (free = r)));
    typed(store, "one");
    await vi.advanceTimersByTimeAsync(800);
    typed(store, "two");
    store.change({ ...store.doc, facts: { ...store.doc.facts, priceBdt: 5 } });
    await vi.advanceTimersByTimeAsync(3000);
    expect(server.calls).toHaveLength(1);
    free();
    await vi.advanceTimersByTimeAsync(3000);
    expect(server.calls).toHaveLength(2);
    expect(server.calls[1]).toMatchObject({ revision: 2, facts: { priceBdt: 5 } });
    expect(server.calls[1]!.modules![0]!.lessons[0]!.title).toBe("two");
    expect(store.state.save).toBe("saved");
  });

  it("sends nothing when a change was taken back before it was saved", async () => {
    typed(store, "x");
    typed(store, "a");
    await vi.advanceTimersByTimeAsync(5000);
    expect(server.calls).toHaveLength(0);
    expect(store.state.save).toBe("saved");
  });

  it("keeps the stored course name while the field is empty", async () => {
    store.change({ ...store.doc, facts: { ...store.doc.facts, title: " " } }, "title");
    await vi.advanceTimersByTimeAsync(5000);
    expect(server.calls).toHaveLength(0);
    store.change({ ...store.doc, facts: { ...store.doc.facts, priceBdt: 9 } });
    await vi.advanceTimersByTimeAsync(5000);
    expect(server.calls[0]!.facts).toEqual({ priceBdt: 9 });
  });
});

describe("when saving fails", () => {
  it("repeats the lost request exactly as it was, then sends what changed since", async () => {
    server.script.push("lost");
    typed(store, "one");
    await vi.advanceTimersByTimeAsync(800);
    expect(store.state.save).toBe("failed");
    expect(store.hasUnsaved()).toBe(true);
    typed(store, "two");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(server.calls.map((c) => [c.revision, c.modules![0]!.lessons[0]!.title])).toEqual([[1, "one"], [1, "one"], [2, "two"]]);
    expect(store.state.save).toBe("saved");
  });
  it("tries again by itself when the server is busy, and at once when asked", async () => {
    server.script.push("busy", "busy");
    typed(store, "one");
    await vi.advanceTimersByTimeAsync(800);
    expect(store.state.save).toBe("failed");
    expect(await store.flush()).toBe(false);
    expect(await store.flush()).toBe(true);
    expect(server.calls).toHaveLength(3);
  });
  it("does not hammer the server with something it will never accept", async () => {
    server.script.push("invalid");
    typed(store, "one");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(server.calls).toHaveLength(1);
    expect(store.state.save).toBe("failed");
    typed(store, "two");
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.state.save).toBe("saved");
  });
  it("stops at a conflict until the course is loaded again", async () => {
    server.script.push("conflict");
    typed(store, "one");
    await vi.advanceTimersByTimeAsync(800);
    expect(store.state.save).toBe("conflict");
    typed(store, "two");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.calls).toHaveLength(1);
    expect(await store.flush()).toBe(false);
    expect(await store.reload()).toBe(true);
    expect(store.doc.facts.title).toBe("From server");
    expect(store.state).toMatchObject({ save: "saved", canUndo: false, epoch: 1 });
    typed(store, "three");
    await vi.advanceTimersByTimeAsync(800);
    expect(server.calls[1]).toMatchObject({ revision: 50 });
  });
});

describe("undo", () => {
  it("takes back a run of typing in one step and moves one by one, and saves the result", async () => {
    typed(store, "x");
    typed(store, "xy");
    store.change(moveLesson(store.doc, "a", "m2", 0));
    store.change(moveLesson(store.doc, "b", "m2", 0));
    expect(shape(store.doc)).toBe("|ba");
    store.undo();
    expect(shape(store.doc)).toBe("b|a");
    store.undo();
    expect(shape(store.doc)).toBe("ab|");
    expect(store.doc.modules[0]!.lessons[0]!.title).toBe("xy");
    store.undo();
    expect(store.doc.modules[0]!.lessons[0]!.title).toBe("a");
    expect(store.state.canUndo).toBe(false);
    store.undo();
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.state.save).toBe("saved");
  });

  it("never brings back a lesson that was deleted for good, but still undoes what came before", async () => {
    store.change(moveLesson(store.doc, "a", "m2", 0));
    store.remove(["b"]);
    expect(shape(store.doc)).toBe("|a");
    await vi.advanceTimersByTimeAsync(800);
    expect(server.calls[0]!.confirmed).toEqual(["b"]);
    store.undo();
    expect(shape(store.doc)).toBe("a|");
    await vi.advanceTimersByTimeAsync(800);
    expect(server.calls[1]!.confirmed).toEqual([]);
  });

  it("a block whose content was deleted does not come back empty", () => {
    store.change(patchLesson(store.doc, "a", { blocks: ["QUIZ"] }));
    store.change(patchLesson(store.doc, "a", { title: "Renamed" }));
    store.removeBlock("a", "QUIZ");
    expect(store.doc.modules[0]!.lessons[0]!.blocks).toEqual([]);
    store.undo();
    expect(store.doc.modules[0]!.lessons[0]).toMatchObject({ title: "a", blocks: [] });
  });

  it("undo leaves a block in place that is being written", () => {
    store.change(patchLesson(store.doc, "a", { blocks: ["QUIZ"] }));
    store.edit("a", "QUIZ", { half: true }, null);
    store.undo();
    expect(store.doc.modules[0]!.lessons[0]!.blocks).toEqual(["QUIZ"]);
  });

  it("does not delete a lesson that got content since it was added", () => {
    const added = { ...store.doc, modules: [{ ...store.doc.modules[0]!, lessons: [...store.doc.modules[0]!.lessons, lesson("n")] }, store.doc.modules[1]!] };
    store.change(added);
    store.edit("n", "QUIZ", { half: true }, null);
    store.undo();
    expect(shape(store.doc)).toBe("abn|");
    expect(store.state.canUndo).toBe(false);
  });
});

describe("lesson content", () => {
  const write = (text: string) => store.edit("a", "TEXT", text, { kind: "TEXT", data: text });

  it("saves the lesson first, then its text, each from the last known version", async () => {
    typed(store, "one");
    expect(await store.openLesson("a")).toBe(true);
    expect(server.calls).toHaveLength(1);
    write("Hello");
    typed(store, "two");
    await vi.advanceTimersByTimeAsync(800);
    expect(server.calls).toHaveLength(2);
    expect(server.texts).toEqual([["v0", "Hello"]]);
    expect(store.info("a").text).toBe(true);
    expect(store.state.lessons.a!.text).toEqual({ version: "v1", data: "Hello" });
    write("Hello!");
    await vi.advanceTimersByTimeAsync(800);
    expect(server.texts[1]).toEqual(["v1", "Hello!"]);
    expect(store.state.drafts).toEqual({});
  });

  it("keeps what is not complete yet, without sending it and without calling it saved for good", async () => {
    await store.openLesson("a");
    store.edit("a", "QUIZ", { half: true }, null);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.texts).toHaveLength(0);
    expect(store.hasUnsaved()).toBe(true);
    expect(store.state.drafts["a/QUIZ"]!.form).toEqual({ half: true });
  });

  it("leaves a newer edit in place when an older one was just saved", async () => {
    await store.openLesson("a");
    let free = () => {};
    server.script.push(new Promise<void>((r) => (free = r)));
    write("one");
    await vi.advanceTimersByTimeAsync(800);
    write("two");
    free();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.state.drafts["a/TEXT"]!.form).toBe("two");
    await vi.advanceTimersByTimeAsync(5000);
    expect(server.texts).toEqual([["v0", "one"], ["v1", "two"]]);
    expect(store.state.save).toBe("saved");
  });
});

describe("catching up with other tabs", () => {
  it("takes a newer course when everything here is saved, never over unsaved work", async () => {
    typed(store, "mine");
    await store.refresh();
    expect(store.doc.facts.title).toBe("Course");
    await vi.advanceTimersByTimeAsync(800);
    await store.refresh();
    expect(store.doc.facts.title).toBe("From server");
    expect(store.state.canUndo).toBe(false);
    // An older copy (a cached page) changes nothing.
    store.meet(course);
    expect(store.doc.facts.title).toBe("From server");
  });
  it("runs a call alone, after everything is saved", async () => {
    typed(store, "one");
    const seen = await store.alone(async () => server.calls.length);
    expect(seen).toBe(1);
    server.script.push("lost");
    typed(store, "two");
    expect(await store.alone(async () => "never")).toBeNull();
  });
});

describe("news about videos", () => {
  const ready = { a: { ...EMPTY_INFO, durationSec: 65, video: { status: "READY" as const, name: "v.mp4", durationSec: 65, error: null } } };
  const upload = (kind: "VIDEO" | "FILE") => ({ id: "u1", lessonId: "a", kind, name: "x", percent: 0, state: "failed" as const, error: null });

  it("arrives although a file of the same lesson could not be sent", () => {
    store.setUploads([upload("FILE")]);
    store.mergeVideos(ready);
    expect(store.info("a")).toMatchObject({ durationSec: 65, video: { status: "READY" } });
  });
  it("waits while another video of the lesson is on its way", () => {
    store.setUploads([upload("VIDEO")]);
    store.mergeVideos(ready);
    expect(store.info("a").video).toBeNull();
  });
});
