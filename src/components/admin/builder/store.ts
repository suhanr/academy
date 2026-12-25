import type { MessageKey } from "@/lib/i18n/en";
import type { ContentInput, LessonData } from "@/server/builder/content";
import type { SaveCourseInput } from "@/server/builder/course";
import type { LessonBlockKind } from "@/lib/lesson-blocks";
import {
  EMPTY_INFO, forget, hasContent, isPrecious, sameDoc, stepBack,
  type BuilderCourse, type CourseDoc, type Facts, type Gone, type LessonInfo,
} from "@/server/builder/model";

// Everything the builder knows, outside React: the course, what is not saved yet, and the way back.
// One request at a time, so changes always reach the server in the order they were made.

type Failure = { ok: false; error: MessageKey };
export type BuilderApi = {
  loadCourse(courseId: string): Promise<{ ok: true; course: BuilderCourse } | Failure>;
  saveCourse(courseId: string, input: SaveCourseInput): Promise<{ ok: true; revision: number } | Failure>;
  loadLesson(courseId: string, lessonId: string): Promise<{ ok: true; lesson: LessonData } | Failure>;
  saveContent(lessonId: string, version: string, input: ContentInput): Promise<{ ok: true; version: string } | Failure>;
};

export type SaveState = "saved" | "saving" | "failed" | "conflict";
/** Unsaved text, quiz or practice. `input` is null while it is not complete enough to be stored. */
export type Draft = { form: unknown; input: ContentInput | null };
export type ContentKind = ContentInput["kind"];
/** A planned live class is stored by its own button; its half-filled form is only kept safe here. */
type DraftKind = ContentKind | "LIVE";
export type Upload = { id: string; lessonId: string; kind: "VIDEO" | "FILE"; name: string; percent: number; state: "waiting" | "sending" | "failed"; error: MessageKey | null };

export type BuilderState = {
  course: BuilderCourse;
  save: SaveState;
  canUndo: boolean;
  /** Content of the lessons that were opened, as the server has it. */
  lessons: Readonly<Record<string, LessonData>>;
  drafts: Readonly<Record<string, Draft>>;
  uploads: readonly Upload[];
  /** Goes up when everything was loaded again: open editors must start over. */
  epoch: number;
};

type Job = { send: () => Promise<{ ok: true } | Failure>; done: () => void };

const DEBOUNCE_MS = 700;
/** Somebody who types without a pause still gets saved this often. */
const MAX_WAIT_MS = 4000;
const RETRY_MS = [2000, 5000, 10_000, 20_000, 30_000];
const MAX_STEPS = 60;
/** These mean "the course is not what this page thinks": only loading it again helps. */
const STALE: readonly MessageKey[] = ["builder.error.conflict", "admin.error.notFound"];

const SLOT = { TEXT: "text", QUIZ: "quiz", PRACTICE: "practice" } as const satisfies Record<ContentKind, keyof LessonData>;
export const draftKey = (lessonId: string, kind: LessonBlockKind) => `${lessonId}/${kind}`;

/** A course without a name cannot be stored; until there is one the old name stays. */
const storable = (doc: CourseDoc, base: CourseDoc): CourseDoc => (doc.facts.title.trim() ? doc : { ...doc, facts: { ...doc.facts, title: base.facts.title } });

export class BuilderStore {
  state: BuilderState;
  private listeners = new Set<() => void>();
  private past: CourseDoc[] = [];
  /** The current run of typing: one step back undoes all of it. */
  private run = "";
  /** What the server has. */
  private base: CourseDoc;
  private revision: number;
  private confirmed = new Set<string>();
  /** A request whose answer never came. It may have arrived, so it is repeated as it was before anything else. */
  private lost: Job | null = null;
  private busy = false;
  private urgent = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private tries = 0;
  private lastChange = 0;
  private dirtySince = 0;
  private waiting: Array<(ok: boolean) => void> = [];

  constructor(course: BuilderCourse, private api: BuilderApi) {
    this.base = course.doc;
    this.revision = course.revision;
    this.state = { course, save: "saved", canUndo: false, lessons: {}, drafts: {}, uploads: [], epoch: 0 };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getState = (): BuilderState => this.state;

  private patch(p: Partial<BuilderState>): void {
    this.state = { ...this.state, ...p };
    for (const l of this.listeners) l();
  }

  get id(): string {
    return this.state.course.id;
  }
  get doc(): CourseDoc {
    return this.state.course.doc;
  }
  info(lessonId: string): LessonInfo {
    return this.state.course.info[lessonId] ?? EMPTY_INFO;
  }
  /** True when a lesson (or one block of it) has something that undo could not bring back, saved or not. */
  holds = (lessonId: string, kind?: LessonBlockKind): boolean =>
    (kind ? hasContent(this.info(lessonId))[kind] : isPrecious(this.info(lessonId))) ||
    Object.keys(this.state.drafts).some((k) => (kind ? k === `${lessonId}/${kind}` : k.startsWith(`${lessonId}/`))) ||
    this.state.uploads.some((u) => u.lessonId === lessonId && (!kind || u.kind === kind));

  // ---------- Changing ----------

  /** Shows `next` and saves it soon. `run` names a run of typing, which becomes a single undo step. */
  change(next: CourseDoc, run = ""): void {
    if (next === this.doc) return;
    if (!run || run !== this.run) this.past = [...this.past.slice(1 - MAX_STEPS), this.doc];
    this.run = run;
    this.setDoc(next);
    this.touch();
  }

  undo(): void {
    let step = this.past.pop();
    while (step) {
      const next = stepBack(step, this.doc, this.holds);
      if (!sameDoc(next, this.doc)) {
        this.run = "";
        this.setDoc(next);
        return this.touch();
      }
      step = this.past.pop();
    }
    this.patch({ canUndo: false });
  }

  /** Deletes lessons for good (the trainer said yes), and their module when `moduleId` is given. */
  remove(lessonIds: string[], moduleId?: string): void {
    const gone = { lessons: new Set(lessonIds), moduleId };
    for (const id of lessonIds) this.confirmed.add(id);
    const mine = (key: string) => gone.lessons.has(key.split("/")[0]!);
    this.patch({
      drafts: Object.fromEntries(Object.entries(this.state.drafts).filter(([k]) => !mine(k))),
      lessons: Object.fromEntries(Object.entries(this.state.lessons).filter(([k]) => !mine(k))),
    });
    this.forget(gone);
  }

  /** Takes a block off a lesson whose content is already deleted. */
  removeBlock(lessonId: string, kind: LessonBlockKind): void {
    this.forget({ block: { lessonId, kind } });
  }

  private forget(gone: Gone): void {
    this.past = this.past.map((step) => forget(step, gone));
    this.run = "";
    this.setDoc(forget(this.doc, gone));
    this.touch();
  }

  private setDoc(doc: CourseDoc): void {
    this.patch({ course: { ...this.state.course, doc }, canUndo: this.past.length > 0 });
  }

  /** Something about a lesson that the server already knows (an upload, a new file) or will soon. */
  setInfo(lessonId: string, change: Partial<LessonInfo>): void {
    const { course } = this.state;
    this.patch({ course: { ...course, info: { ...course.info, [lessonId]: { ...this.info(lessonId), ...change } } } });
  }

  /** News from the converter. Only about videos: the rest may be older than what is on the screen. */
  mergeVideos(info: Record<string, LessonInfo>): void {
    const next = { ...this.state.course.info };
    let changed = false;
    for (const [id, { video, durationSec }] of Object.entries(info)) {
      const old = this.info(id);
      if (this.state.uploads.some((u) => u.lessonId === id && u.kind === "VIDEO") || (old.durationSec === durationSec && JSON.stringify(old.video) === JSON.stringify(video))) continue;
      next[id] = { ...old, video, durationSec };
      changed = true;
    }
    if (changed) this.patch({ course: { ...this.state.course, info: next } });
  }

  setPublished(status: BuilderCourse["status"], revision: number): void {
    this.revision = revision;
    this.patch({ course: { ...this.state.course, status } });
  }

  setUploads(uploads: readonly Upload[]): void {
    this.patch({ uploads });
  }

  // ---------- Lesson content ----------

  /** Fetches what a lesson holds. Unsaved work in it stays as it is. */
  async openLesson(lessonId: string): Promise<boolean> {
    // The lesson itself may be a second old: the server must know it first.
    if (!(await this.flush())) return this.state.lessons[lessonId] !== undefined;
    const r = await this.api.loadLesson(this.id, lessonId).catch(() => null);
    if (!r?.ok) return false;
    this.patch({ lessons: { ...this.state.lessons, [lessonId]: r.lesson } });
    return true;
  }

  edit(lessonId: string, kind: DraftKind, form: unknown, input: ContentInput | null): void {
    this.patch({ drafts: { ...this.state.drafts, [draftKey(lessonId, kind)]: { form, input } } });
    if (input?.kind === "TEXT") this.setInfo(lessonId, { text: input.data.trim() !== "" });
    if (input?.kind === "QUIZ") this.setInfo(lessonId, { questions: input.data.questions.length });
    if (input?.kind === "PRACTICE") this.setInfo(lessonId, { practice: true });
    this.touch();
  }

  /** Forgets what was not saved in one block (it is about to be deleted, or was put back). */
  drop(lessonId: string, kind: LessonBlockKind): void {
    this.patch({ drafts: Object.fromEntries(Object.entries(this.state.drafts).filter(([key]) => key !== draftKey(lessonId, kind))) });
  }

  /** Files are stored one by one, outside the queue; this keeps the opened lesson and the list in step. */
  setFiles(lessonId: string, change: (files: LessonData["files"]) => LessonData["files"]): void {
    const lesson = this.state.lessons[lessonId];
    const files = lesson ? change(lesson.files) : [];
    if (lesson) this.patch({ lessons: { ...this.state.lessons, [lessonId]: { ...lesson, files } } });
    this.setInfo(lessonId, { files: lesson ? files.length : this.info(lessonId).files + 1 });
  }

  // ---------- Saving ----------

  /** The next thing to send, or null when the server has everything. The structure goes first. */
  private nextJob(): Job | null {
    if (this.lost) return this.lost;
    const doc = storable(this.doc, this.base);
    if (!sameDoc(doc, this.base)) {
      const facts = Object.fromEntries(Object.entries(doc.facts).filter(([k, v]) => this.base.facts[k as keyof Facts] !== v)) as Partial<Facts>;
      const modulesChanged = JSON.stringify(doc.modules) !== JSON.stringify(this.base.modules);
      const confirmed = [...this.confirmed];
      const input: SaveCourseInput = {
        revision: this.revision,
        ...(Object.keys(facts).length > 0 ? { facts } : {}),
        ...(modulesChanged ? { modules: doc.modules, confirmed } : {}),
      };
      let revision = this.revision;
      return {
        send: async () => {
          const r = await this.api.saveCourse(this.id, input);
          if (r.ok) revision = r.revision;
          return r;
        },
        done: () => {
          this.base = doc;
          this.revision = revision;
          for (const id of confirmed) this.confirmed.delete(id);
        },
      };
    }
    for (const [key, draft] of Object.entries(this.state.drafts)) {
      const [lessonId, kind] = key.split("/") as [string, ContentKind];
      const loaded = this.state.lessons[lessonId];
      const { input } = draft;
      if (!input || !loaded) continue;
      let version = loaded[SLOT[kind]].version;
      return {
        send: async () => {
          const r = await this.api.saveContent(lessonId, version, input);
          if (r.ok) version = r.version;
          return r;
        },
        done: () => {
          const lesson = this.state.lessons[lessonId];
          if (!lesson) return;
          this.patch({ lessons: { ...this.state.lessons, [lessonId]: { ...lesson, [SLOT[kind]]: { version, data: input.data } } } });
          // Edited again meanwhile: the newer draft stays and goes out next.
          if (this.state.drafts[key] === draft) this.drop(lessonId, kind);
        },
      };
    }
    return null;
  }

  /** Something changed: save it after a short pause in the typing. */
  private touch(): void {
    if (this.state.save === "conflict") return;
    if (!this.nextJob()) {
      // Changed back to what is stored, or not storable yet.
      if (!this.busy) this.settle(true);
      return;
    }
    const now = Date.now();
    this.lastChange = now;
    this.dirtySince ||= now;
    if (this.state.save === "saved") this.patch({ save: "saving" });
    this.wait();
  }

  private wait(): void {
    clearTimeout(this.timer);
    const due = Math.min(this.lastChange + DEBOUNCE_MS, this.dirtySince + MAX_WAIT_MS);
    this.timer = setTimeout(() => void this.pump(), Math.max(0, due - Date.now()));
  }

  private async pump(): Promise<void> {
    clearTimeout(this.timer);
    if (this.busy || this.state.save === "conflict") return;
    this.busy = true;
    try {
      for (let job = this.nextJob(); job; job = this.nextJob()) {
        if (this.state.save !== "saving") this.patch({ save: "saving" });
        const started = Date.now();
        const result = await job.send().catch(() => null);
        if (!result) {
          this.lost = job;
          return this.fail(true);
        }
        this.lost = null;
        if (!result.ok) {
          if (!STALE.includes(result.error)) return this.fail(result.error !== "admin.error.invalidInput");
          this.patch({ save: "conflict" });
          return this.release(false);
        }
        this.tries = 0;
        job.done();
        // Changed while this was on its way: give the typing its pause again.
        this.dirtySince = this.lastChange > started ? started : 0;
        if (this.dirtySince && !this.urgent && this.nextJob()) return this.wait();
      }
      this.settle(true);
    } finally {
      this.busy = false;
    }
  }

  private settle(ok: boolean): void {
    clearTimeout(this.timer);
    this.dirtySince = 0;
    if (this.state.save !== "saved") this.patch({ save: "saved" });
    this.release(ok);
  }

  private fail(again: boolean): void {
    this.patch({ save: "failed" });
    if (again) this.timer = setTimeout(() => void this.pump(), RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)]);
    this.release(false);
  }

  private release(ok: boolean): void {
    this.urgent = false;
    for (const resolve of this.waiting.splice(0)) resolve(ok);
  }

  /** Saves everything now. False when that did not work. */
  flush(): Promise<boolean> {
    if (this.state.save === "conflict") return Promise.resolve(false);
    if (!this.busy && !this.nextJob()) return Promise.resolve(true);
    this.urgent = true;
    const done = new Promise<boolean>((resolve) => this.waiting.push(resolve));
    void this.pump();
    return done;
  }

  /** Runs a call that changes the course by itself (publishing), with nothing else on its way. */
  async alone<T>(call: () => Promise<T>): Promise<T | null> {
    if (!(await this.flush())) return null;
    this.busy = true;
    try {
      return await call();
    } finally {
      this.busy = false;
      if (this.nextJob()) this.touch();
    }
  }

  /** Work that would be lost with the page. */
  hasUnsaved(): boolean {
    return this.busy || this.nextJob() !== null || Object.keys(this.state.drafts).length > 0 || this.state.uploads.some((u) => u.state !== "failed");
  }

  // ---------- Loading again ----------

  /** Takes over a newer state from the server, unless there is work here that is not saved. */
  meet(course: BuilderCourse): void {
    if (this.busy || this.nextJob() || this.state.save === "conflict" || course.revision < this.revision) return;
    const moved = course.revision !== this.revision;
    const uploading = new Set(this.state.uploads.map((u) => u.lessonId));
    const info = { ...course.info };
    for (const id of uploading) if (info[id]) info[id] = { ...info[id], video: this.info(id).video };
    if (moved) {
      this.base = course.doc;
      this.revision = course.revision;
      this.past = [];
    }
    this.patch({ course: { ...course, doc: moved ? course.doc : this.doc, info }, canUndo: this.past.length > 0 });
  }

  /** Quietly catches up with other tabs. */
  async refresh(): Promise<void> {
    if (this.busy || this.nextJob()) return;
    const r = await this.api.loadCourse(this.id).catch(() => null);
    if (r?.ok) this.meet(r.course);
  }

  /** Drops everything that is only here and starts from what the server has. */
  async reload(): Promise<boolean> {
    const r = await this.api.loadCourse(this.id).catch(() => null);
    if (!r?.ok) return false;
    clearTimeout(this.timer);
    this.lost = null;
    this.confirmed.clear();
    this.past = [];
    this.run = "";
    this.base = r.course.doc;
    this.revision = r.course.revision;
    this.patch({ course: r.course, lessons: {}, drafts: {}, canUndo: false, epoch: this.state.epoch + 1 });
    this.settle(true);
    return true;
  }
}
