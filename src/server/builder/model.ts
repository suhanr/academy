import type { LevelKey } from "@/lib/catalog-meta";
import { LESSON_BLOCKS, type LessonBlockKind, type LessonContent } from "@/lib/lesson-blocks";

// The course as the builder holds it. Pure: the browser and the server both use this file, so it
// must not import anything that only one of them has.

/** What the course page says about the course. */
export type Facts = {
  title: string;
  summary: string;
  description: string;
  priceBdt: number;
  thumbnailUrl: string | null;
  category: string;
  level: LevelKey;
  instructorName: string;
  instructorTitle: string;
  instructorBio: string;
  instructorImage: string;
  outcomes: string;
  requirements: string;
  sequential: boolean;
};
/** `intro`: one or two lines under the lesson's name. The reading text is content, not part of this. */
export type BuilderLesson = { id: string; title: string; intro: string; blocks: LessonBlockKind[]; isFreePreview: boolean };
export type BuilderModule = { id: string; title: string; subtitle: string; lessons: BuilderLesson[] };
/** The part that saves itself and can be undone. */
export type CourseDoc = { facts: Facts; modules: BuilderModule[] };

export type VideoInfo = { status: "UPLOADING" | "PROCESSING" | "READY" | "FAILED"; name: string; durationSec: number | null; error: string | null };
/** What really exists behind a lesson. Not part of the document: undo never touches it. */
export type LessonInfo = {
  video: VideoInfo | null;
  text: boolean;
  questions: number;
  practice: boolean;
  files: number;
  live: number;
  /** Students who left something on the lesson: progress, answers, notes, questions. */
  students: number;
  durationSec: number | null;
};
export const EMPTY_INFO: LessonInfo = { video: null, text: false, questions: 0, practice: false, files: 0, live: 0, students: 0, durationSec: null };

export type BuilderCourse = {
  id: string;
  slug: string;
  status: "DRAFT" | "PUBLISHED";
  /** Changes with every saved change of the document; a save names the one it started from. */
  revision: number;
  enrolled: number;
  coverTheme: number;
  doc: CourseDoc;
  info: Record<string, LessonInfo>;
};

export const LIMITS = { modules: 60, lessons: 400, title: 200, lines: 12, price: 10_000_000, minutes: 1440 } as const;

/** Content that exists, whatever its state (a video still being prepared counts). */
export function hasContent(i: LessonInfo): LessonContent {
  return { VIDEO: i.video !== null, TEXT: i.text, QUIZ: i.questions > 0, PRACTICE: i.practice, FILE: i.files > 0, LIVE: i.live > 0 };
}

/** Content a student can use now. */
export function isReady(i: LessonInfo): boolean {
  return i.video?.status === "READY" || LESSON_BLOCKS.some((k) => k !== "VIDEO" && hasContent(i)[k]);
}

/** True when deleting the lesson would lose something undo cannot bring back. */
export function isPrecious(i: LessonInfo | undefined): boolean {
  return !!i && (i.students > 0 || LESSON_BLOCKS.some((k) => hasContent(i)[k]));
}

/** What stands between the course and publishing: lists of lesson ids. */
export type PublishProblems = { noName: boolean; noLessons: boolean; unnamed: string[]; empty: string[]; processing: string[] };

export function publishProblems(doc: { facts: { title: string }; modules: Array<{ lessons: Array<{ id: string; title: string }> }> }, info: Record<string, LessonInfo>): PublishProblems {
  const lessons = doc.modules.flatMap((m) => m.lessons);
  const notReady = lessons.filter((l) => !isReady(info[l.id] ?? EMPTY_INFO));
  const processing = notReady.filter((l) => info[l.id]?.video?.status === "PROCESSING");
  return {
    noName: doc.facts.title.trim() === "",
    noLessons: lessons.length === 0,
    unnamed: lessons.filter((l) => l.title.trim() === "").map((l) => l.id),
    empty: notReady.filter((l) => !processing.includes(l)).map((l) => l.id),
    processing: processing.map((l) => l.id),
  };
}

export function canPublish(p: PublishProblems): boolean {
  return !p.noName && !p.noLessons && p.unnamed.length === 0 && p.empty.length === 0 && p.processing.length === 0;
}

/** Lessons with an empty place for something: fine to publish (students never see it), good to know. */
export function openPlaces(modules: BuilderModule[], info: Record<string, LessonInfo>): string[] {
  return modules.flatMap((m) => m.lessons).filter((l) => isReady(info[l.id] ?? EMPTY_INFO) && l.blocks.some((k) => !hasContent(info[l.id] ?? EMPTY_INFO)[k])).map((l) => l.id);
}

/**
 * The one or two lines under a lesson's name. Before the builder `description` was the reading text;
 * a migration copied it to `body` and left the original for the version before, so a description
 * that repeats the text is not an introduction.
 */
export const introOf = (l: { body: string; description: string | null }): string => (l.description === l.body ? "" : (l.description?.trim() ?? ""));

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
/** Ids are made in the browser, so a new row can be edited, moved and undone before it was ever saved. */
export function newId(): string {
  // 252 is the largest multiple of 36 in a byte: dropping the rest keeps every letter equally likely.
  let id = "";
  while (id.length < 24) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 252 && id.length < 24) id += ALPHABET[b % 36];
  return `c${id}`;
}

export function findLesson(doc: CourseDoc, id: string): { module: BuilderModule; lesson: BuilderLesson; index: number } | null {
  for (const m of doc.modules) {
    const index = m.lessons.findIndex((l) => l.id === id);
    if (index >= 0) return { module: m, lesson: m.lessons[index]!, index };
  }
  return null;
}

export const patchModule = (doc: CourseDoc, id: string, patch: Partial<Omit<BuilderModule, "id">>): CourseDoc => ({
  ...doc,
  modules: doc.modules.map((m) => (m.id === id ? { ...m, ...patch } : m)),
});

export function patchLesson(doc: CourseDoc, id: string, patch: Partial<Omit<BuilderLesson, "id">>): CourseDoc {
  const at = findLesson(doc, id);
  if (!at) return doc;
  return patchModule(doc, at.module.id, { lessons: at.module.lessons.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
}

/** `index` is the gap the lesson goes into, counted while it still sits in its old place. */
export function moveLesson(doc: CourseDoc, id: string, moduleId: string, index: number): CourseDoc {
  const at = findLesson(doc, id);
  const target = doc.modules.find((m) => m.id === moduleId);
  if (!at || !target) return doc;
  const same = at.module.id === moduleId;
  const to = same && index > at.index ? index - 1 : index;
  if (same && to === at.index) return doc;
  const without = patchModule(doc, at.module.id, { lessons: at.module.lessons.filter((l) => l.id !== id) });
  const list = [...without.modules.find((m) => m.id === moduleId)!.lessons];
  list.splice(to, 0, at.lesson);
  return patchModule(without, moduleId, { lessons: list });
}

export function moveModule(doc: CourseDoc, id: string, index: number): CourseDoc {
  const from = doc.modules.findIndex((m) => m.id === id);
  const to = index > from ? index - 1 : index;
  if (from < 0 || to === from) return doc;
  const modules = [...doc.modules];
  modules.splice(to, 0, modules.splice(from, 1)[0]!);
  return { ...doc, modules };
}

export const sameDoc = (a: CourseDoc, b: CourseDoc): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What was deleted for good. */
export type Gone = { lessons?: ReadonlySet<string>; moduleId?: string; block?: { lessonId: string; kind: LessonBlockKind } };

/**
 * Rewrites an undo step after something was deleted for good, so that going back never shows an
 * empty shell in its place. Lessons that sat in a deleted module but still exist move to its neighbour.
 */
export function forget(step: CourseDoc, { lessons, moduleId, block }: Gone): CourseDoc {
  if (block) {
    const at = findLesson(step, block.lessonId);
    return at?.lesson.blocks.includes(block.kind) ? patchLesson(step, block.lessonId, { blocks: at.lesson.blocks.filter((k) => k !== block.kind) }) : step;
  }
  const modules = step.modules.map((m) => (m.lessons.some((l) => lessons?.has(l.id)) ? { ...m, lessons: m.lessons.filter((l) => !lessons?.has(l.id)) } : m));
  const at = modules.findIndex((m) => m.id === moduleId);
  if (at < 0) return { ...step, modules };
  const [dropped] = modules.splice(at, 1);
  const heir = Math.min(at, modules.length - 1);
  if (heir >= 0 && dropped!.lessons.length > 0) modules[heir] = { ...modules[heir]!, lessons: [...modules[heir]!.lessons, ...dropped!.lessons] };
  return { ...step, modules };
}

/** What undo really shows: the earlier step, but never without a lesson or a block that `holds` something. */
export function stepBack(step: CourseDoc, now: CourseDoc, holds: (lessonId: string, kind?: LessonBlockKind) => boolean): CourseDoc {
  let out = step;
  for (const m of now.modules) {
    for (const l of m.lessons) {
      const then = findLesson(out, l.id)?.lesson;
      if (then) {
        const kept = l.blocks.filter((k) => !then.blocks.includes(k) && holds(l.id, k));
        if (kept.length > 0) out = patchLesson(out, l.id, { blocks: [...then.blocks, ...kept] });
        continue;
      }
      if (!holds(l.id)) continue;
      const home = out.modules.find((x) => x.id === m.id);
      out = home ? patchModule(out, m.id, { lessons: [...home.lessons, l] }) : { ...out, modules: [...out.modules, { ...m, lessons: [l] }] };
    }
  }
  return out;
}
