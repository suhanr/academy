import { flushSync } from "react-dom";
import type { LessonBlockKind } from "@/lib/lesson-blocks";
import { findLesson, hasContent, LIMITS, newId, patchLesson, patchModule, type BuilderLesson, type CourseDoc, type LessonInfo } from "@/server/builder/model";
import { clearBlockAction } from "@/server/builder/actions";
import { BLOCK } from "./bits";
import type { Env } from "./context";
import type { ContentKind } from "./store";
import { fileFor } from "./uploads";

// What the trainer can do to modules and lessons, shared by the list, the drawer and the keyboard.

export const nameId = (id: string) => `name-${id}`;
export const gripId = (id: string) => `grip-${id}`;

/** Draws a change at once and puts the cursor in a name: phones open the keyboard only inside the tap itself. */
function changeAndFocus({ store }: Env, next: CourseDoc, target: string): void {
  flushSync(() => store.change(next));
  document.getElementById(target)?.focus();
}

export function addModule(env: Env): string | null {
  const { store } = env;
  if (store.doc.modules.length >= LIMITS.modules) return null;
  const id = newId();
  changeAndFocus(env, { ...store.doc, modules: [...store.doc.modules, { id, title: "", subtitle: "", lessons: [] }] }, nameId(id));
  return id;
}

/** Adds an empty lesson after `after`, or at the end of the module. Returns its id. */
export function addLesson(env: Env, moduleId: string, after?: string): string | null {
  const { store } = env;
  const target = store.doc.modules.find((m) => m.id === moduleId);
  if (!target || store.doc.modules.reduce((n, m) => n + m.lessons.length, 0) >= LIMITS.lessons) return null;
  const lesson: BuilderLesson = { id: newId(), title: "", blocks: [], isFreePreview: false };
  const lessons = [...target.lessons];
  lessons.splice(after ? lessons.findIndex((l) => l.id === after) + 1 : lessons.length, 0, lesson);
  changeAndFocus(env, patchModule(store.doc, moduleId, { lessons }), nameId(lesson.id));
  return lesson.id;
}

/** What a lesson would take with it, in the trainer's words. */
function losses({ t }: Env, info: LessonInfo): string[] {
  return (Object.entries(hasContent(info)) as Array<[LessonBlockKind, boolean]>).filter(([, has]) => has).map(([k]) => t(BLOCK[k].label));
}

export async function deleteLesson(env: Env, lessonId: string): Promise<void> {
  const { store, uploads, t } = env;
  const at = findLesson(store.doc, lessonId);
  if (!at) return;
  const name = at.lesson.title.trim() || t("builder.lesson.unnamed");
  if (!store.holds(lessonId)) {
    store.change(patchModule(store.doc, at.module.id, { lessons: at.module.lessons.filter((l) => l.id !== lessonId) }));
    env.toast({ text: t("builder.lesson.deleted", { name }), action: { label: t("builder.undo"), run: () => store.undo() } });
    return;
  }
  const info = store.info(lessonId);
  const yes = await env.ask({
    title: t("builder.lesson.deleteTitle", { name }),
    body: t("builder.lesson.deleteBody"),
    points: [...losses(env, info), ...(info.students > 0 ? [t("builder.delete.students", { n: info.students })] : [])],
    yes: t("builder.deleteYes"),
    danger: true,
  });
  if (!yes) return;
  uploads.cancelLessons([lessonId]);
  store.remove([lessonId]);
  env.toast({ text: t("builder.lesson.deleted", { name }) });
}

export async function deleteModule(env: Env, moduleId: string): Promise<void> {
  const { store, uploads, t } = env;
  const target = store.doc.modules.find((m) => m.id === moduleId);
  if (!target) return;
  const name = target.title.trim() || t("builder.module.unnamed");
  const full = target.lessons.filter((l) => store.holds(l.id));
  if (full.length === 0) {
    store.change({ ...store.doc, modules: store.doc.modules.filter((m) => m.id !== moduleId) });
    env.toast({ text: t("builder.module.deleted", { name }), action: { label: t("builder.undo"), run: () => store.undo() } });
    return;
  }
  const students = Math.max(...full.map((l) => store.info(l.id).students));
  const yes = await env.ask({
    title: t("builder.module.deleteTitle", { name }),
    body: t("builder.module.deleteBody", { n: target.lessons.length }),
    points: [...full.slice(0, 8).map((l) => l.title.trim() || t("builder.lesson.unnamed")), ...(full.length > 8 ? [t("builder.andMore", { n: full.length - 8 })] : []), ...(students > 0 ? [t("builder.delete.students", { n: students })] : [])],
    yes: t("builder.deleteYes"),
    danger: true,
  });
  if (!yes) return;
  const ids = target.lessons.map((l) => l.id);
  uploads.cancelLessons(ids);
  store.remove(ids, moduleId);
  env.toast({ text: t("builder.module.deleted", { name }) });
}

/** Puts a block on a lesson. False when it was there already. */
export function placeBlock({ store }: Env, lessonId: string, kind: LessonBlockKind): boolean {
  const at = findLesson(store.doc, lessonId);
  if (!at || at.lesson.blocks.includes(kind)) return false;
  store.change(patchLesson(store.doc, lessonId, { blocks: [...at.lesson.blocks, kind] }));
  return true;
}

/** Takes a block off a lesson. What it holds is deleted, after a clear question. Returns whether it is gone. */
export async function removeBlock(env: Env, lessonId: string, kind: LessonBlockKind): Promise<boolean> {
  const { store, uploads, t } = env;
  const at = findLesson(store.doc, lessonId);
  if (!at) return false;
  const what = t(BLOCK[kind].label);
  const placed = () => {
    const now = findLesson(store.doc, lessonId);
    return patchLesson(store.doc, lessonId, { blocks: now?.lesson.blocks.filter((b) => b !== kind) ?? [] });
  };
  const drafts = store.state.drafts[`${lessonId}/${kind}`] !== undefined;
  const sending = store.state.uploads.some((u) => u.lessonId === lessonId && u.kind === kind);
  if (!hasContent(store.info(lessonId))[kind] && !drafts && !sending) {
    store.change(placed());
    env.toast({ text: t("builder.block.removed", { what }), action: { label: t("builder.undo"), run: () => store.undo() } });
    return true;
  }
  const { students } = store.info(lessonId);
  const progress = students > 0 && (kind === "QUIZ" || kind === "PRACTICE");
  const yes = await env.ask({
    title: t("builder.block.removeTitle", { what }),
    body: t(kind === "LIVE" ? "builder.block.removeLive" : "builder.block.removeBody"),
    points: progress ? [t("builder.block.removeResults")] : [],
    yes: t("builder.removeYes"),
    danger: true,
  });
  if (!yes) return false;
  for (const u of store.state.uploads) if (u.lessonId === lessonId && u.kind === kind) uploads.cancel(u.id);
  store.drop(lessonId, kind as ContentKind);
  if (hasContent(store.info(lessonId))[kind]) {
    const result = await store.alone(() => clearBlockAction(lessonId, kind)).catch(() => null);
    if (!result?.ok) {
      env.toast({ text: result ? env.error(result.error) : t("builder.failed") });
      return false;
    }
    store.setInfo(lessonId, CLEARED[kind]);
    if (kind === "VIDEO") void store.refresh();
    await store.openLesson(lessonId);
  }
  // Not an undo step: undo would only bring back an empty place.
  store.change(placed());
  env.toast({ text: t("builder.block.removed", { what }) });
  return true;
}

const CLEARED: Record<LessonBlockKind, Partial<LessonInfo>> = { VIDEO: { video: null }, TEXT: { text: false }, QUIZ: { questions: 0 }, PRACTICE: { practice: false }, FILE: { files: 0 }, LIVE: { live: 0 } };

/** Files dropped on a lesson: the block appears and the upload starts. */
export async function takeFiles(env: Env, lessonId: string, files: File[]): Promise<void> {
  const { store, uploads, t } = env;
  for (const file of files) {
    const what = fileFor(file);
    if ("error" in what) {
      env.toast({ text: `${file.name}: ${env.error(what.error)}` });
      continue;
    }
    const old = what.kind === "VIDEO" && store.info(lessonId).video;
    if (old && old.status !== "UPLOADING" && old.status !== "FAILED") {
      if (!(await env.ask({ title: t("builder.video.replaceTitle"), body: t("builder.video.replaceBody"), yes: t("builder.video.replaceYes"), danger: true }))) continue;
    }
    placeBlock(env, lessonId, what.kind);
    uploads.add(lessonId, what.kind, file);
  }
}
