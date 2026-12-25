"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { Lang } from "@/lib/i18n";
import { isLessonBlock, type LessonBlockKind } from "@/lib/lesson-blocks";
import type { MediaLabels } from "@/server/admin/media-labels";
import { loadCourseAction, loadLessonAction, saveContentAction, saveCourseAction, setLessonMinutesAction, setPublishedAction } from "@/server/builder/actions";
import { canPublish, findLesson, LIMITS, publishProblems, type BuilderCourse } from "@/server/builder/model";
import { AskDialog, Name, QUIET, Sheet, ToastView } from "./bits";
import { EnvProvider, translator, useBuilder, useEnv, type Env, type Question, type Say } from "./context";
import { Curriculum } from "./Curriculum";
import { nameId } from "./editing";
import { Facts } from "./Facts";
import { keepDrafts } from "./keep-drafts";
import { LessonDrawer } from "./LessonDrawer";
import { Checklist, missingFacts, Phone } from "./Preview";
import { SaveNote } from "./SaveNote";
import { BuilderStore, type BuilderApi } from "./store";
import { Uploads } from "./uploads";

const api: BuilderApi = { loadCourse: loadCourseAction, saveCourse: saveCourseAction, loadLesson: loadLessonAction, saveContent: saveContentAction, saveMinutes: setLessonMinutesAction };
const POLL_MS = 4000;
const TOAST_MS = 7000;
const OPEN_AT_FIRST = 2;

type Desk = { store: BuilderStore; uploads: Uploads; forget?: () => void };
// Kept outside React: an upload goes on, and the last change is still saved, when the trainer
// opens another page of the admin.
const desks = new Map<string, Desk>();

function newDesk(course: BuilderCourse): Desk {
  const store = new BuilderStore(course, api);
  return { store, uploads: new Uploads(store, (lessonId, file) => store.setFiles(lessonId, (files) => [...files, file])) };
}
function deskFor(course: BuilderCourse): Desk {
  // On the server every request gets its own; there is nobody to come back to it.
  if (typeof window === "undefined") return newDesk(course);
  if (desks.size === 0) {
    window.addEventListener("beforeunload", (e) => {
      if ([...desks.values()].some((d) => d.store.hasUnsaved())) e.preventDefault();
    });
    window.addEventListener("online", () => desks.forEach((d) => void d.store.flush()));
  }
  const known = desks.get(course.id);
  if (known) {
    known.store.meet(course);
    return known;
  }
  const desk = newDesk(course);
  desk.forget = keepDrafts(desk.store);
  desks.set(course.id, desk);
  return desk;
}

/** The course is deleted. */
function forgetDesk(courseId: string): void {
  desks.get(courseId)?.forget?.();
  desks.delete(courseId);
}

export function Builder({ course, labels, media, lang }: { course: BuilderCourse; labels: Record<string, string>; media: MediaLabels; lang: Lang }) {
  const [desk] = useState(() => deskFor(course));
  const [say, setSay] = useState<Say | null>(null);
  const [question, setQuestion] = useState<{ q: Question; answer: (yes: boolean) => void } | null>(null);
  const env = useMemo<Env>(
    () => ({
      ...desk,
      ...translator(labels, lang),
      lang,
      media,
      toast: setSay,
      ask: (q) => new Promise((answer) => setQuestion({ q, answer })),
    }),
    [desk, labels, media, lang],
  );
  useEffect(() => {
    if (!say) return;
    const timer = setTimeout(() => setSay(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [say]);

  // Dialogs live in the browser's top layer, so what belongs over an open lesson is drawn inside it.
  const over = (
    <>
      <div className="pointer-events-none fixed inset-x-3 bottom-4 z-[80] flex flex-col items-center gap-2">
        <Trouble />
        <ToastView say={say} onDone={() => setSay(null)} />
      </div>
      {question ? (
        <AskDialog
          question={question.q}
          onAnswer={(yes) => {
            setQuestion(null);
            question.answer(yes);
          }}
        />
      ) : null}
    </>
  );
  return (
    <EnvProvider value={env}>
      <Page over={over} />
    </EnvProvider>
  );
}

function Page({ over }: { over: React.ReactNode }) {
  const env = useEnv();
  const { store, t } = env;
  const params = useSearchParams();
  const doc = useBuilder((s) => s.course.doc);
  const processing = useBuilder((s) => Object.values(s.course.info).some((i) => i.video?.status === "PROCESSING"));
  // A long course starts as an overview.
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set(store.doc.modules.length > OPEN_AT_FIRST + 1 ? store.doc.modules.slice(OPEN_AT_FIRST).map((m) => m.id) : []));
  const [sheet, setSheet] = useState<"look" | "blocked" | null>(null);

  // The open tab and lesson are in the address, so the browser's Back button closes a lesson.
  const tab = params.get("tab") === "facts" ? "facts" : "lessons";
  const lessonId = params.get("lesson");
  const blockParam = params.get("block");
  const block = isLessonBlock(blockParam) ? blockParam : null;
  const open = lessonId !== null && findLesson(doc, lessonId) !== null;

  const go = useCallback((next: Record<string, string | undefined>, replace = false) => {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => !!e[1])).toString();
    window.history[replace ? "replaceState" : "pushState"](null, "", url);
  }, []);
  const openLesson = useCallback((id: string, kind?: LessonBlockKind) => go({ lesson: id, block: kind }), [go]);
  const goInside = useCallback((id: string, kind?: LessonBlockKind) => go({ lesson: id, block: kind }, true), [go]);
  const closeLesson = useCallback(() => go({}), [go]);

  const jump = (id: string, what: "name" | "content") => {
    setSheet(null);
    const home = findLesson(store.doc, id)?.module.id;
    setClosed((c) => new Set([...c].filter((x) => x !== home)));
    if (what === "content") return openLesson(id);
    go({}, true);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.getElementById(nameId(id));
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    }));
  };

  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      fetch(`/api/admin/videos?courseId=${encodeURIComponent(store.id)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && store.mergeVideos(d.info))
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [processing, store]);

  useEffect(() => {
    const onVisible = () => void (document.hidden ? store.flush() : store.refresh());
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey) || e.shiftKey || (e.target as HTMLElement).closest("input, textarea")) return;
      e.preventDefault();
      store.undo();
    };
    // A file that misses its place must not replace the page.
    const onFile = (e: DragEvent) => e.dataTransfer?.types.includes("Files") && e.preventDefault();
    // Leaving through a link is fine while saving works: it goes on in the background.
    const onLink = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]");
      const stuck = store.state.save === "failed" || store.state.save === "conflict" || Object.values(store.state.drafts).some((d) => d.input === null);
      if (link && !link.getAttribute("target") && stuck && store.hasUnsaved() && !window.confirm(t("builder.leave"))) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("keydown", onKey);
    window.addEventListener("dragover", onFile);
    window.addEventListener("drop", onFile);
    document.addEventListener("click", onLink, true);
    // The page may be an older copy from the browser's memory.
    void store.refresh();
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("dragover", onFile);
      window.removeEventListener("drop", onFile);
      document.removeEventListener("click", onLink, true);
      void store.flush();
    };
  }, [store, t]);

  const checklist = <Checklist onLesson={jump} onFacts={() => { setSheet(null); go({ tab: "facts" }, true); }} />;
  return (
    <main data-wide="">
      <Header onIncomplete={() => setSheet("blocked")} />
      <div className="mt-3 flex flex-wrap items-stretch gap-y-2">
        <div role="tablist" aria-label={t("builder.tabs")} className="flex">
          {(["lessons", "facts"] as const).map((x) => (
            <button key={x} type="button" role="tab" id={`tab-${x}`} aria-controls="builder-panel" aria-selected={tab === x} onClick={() => go(x === "facts" ? { tab: x } : {}, true)} className={`h-12 cursor-pointer px-3 text-[16px] font-medium tb:px-6 ${tab === x ? "bg-ink text-white" : "bg-white text-slate-700 hover:text-slate-950"}`}>{t(`builder.tab.${x}`)}</button>
          ))}
        </div>
        <button type="button" onClick={() => setSheet("look")} className={`${QUIET} ml-auto xl:hidden`}><Icon name="check" className="h-4 w-4" />{t("builder.phone.open")}</button>
      </div>

      <div className="mt-3 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_17.5rem]">
        <div role="tabpanel" id="builder-panel" aria-labelledby={`tab-${tab}`} className="min-w-0">
          {tab === "facts" ? <Facts onForget={() => forgetDesk(store.id)} /> : <Curriculum closed={closed} setClosed={setClosed} onOpen={openLesson} />}
        </div>
        <aside aria-label={t("builder.phone.title")} className="hidden xl:sticky xl:top-20 xl:block xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto">
          <p className="mb-2 text-[15px] font-medium text-slate-700">{t("builder.phone.title")}</p>
          <Phone />
          <div className="mt-3">{checklist}</div>
        </aside>
      </div>

      {sheet ? (
        <Sheet label={t(sheet === "look" ? "builder.phone.title" : "builder.publish.blocked")} onClose={() => setSheet(null)} className="max-w-[28rem]">
          <div className="p-4 tb:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className={sheet === "look" ? "text-[17px] font-medium" : "jost text-[25px] normal-case"}>{t(sheet === "look" ? "builder.phone.title" : "builder.publish.blocked")}</h2>
              <button type="button" aria-label={t("builder.close")} onClick={() => setSheet(null)} className="grid h-11 w-11 cursor-pointer place-items-center text-slate-600 hover:text-brand-600"><Icon name="close" className="h-5 w-5" /></button>
            </div>
            {checklist}
            {sheet === "look" ? <div className="mt-4"><Phone /></div> : null}
          </div>
        </Sheet>
      ) : null}
      {open ? <LessonDrawer lessonId={lessonId} kind={block} onGo={goInside} onClose={closeLesson}>{over}</LessonDrawer> : over}
    </main>
  );
}

function Header({ onIncomplete }: { onIncomplete: () => void }) {
  const env = useEnv();
  const { store, t } = env;
  const title = useBuilder((s) => s.course.doc.facts.title);
  const slug = useBuilder((s) => s.course.slug);
  const live = useBuilder((s) => s.course.status === "PUBLISHED");
  const canUndo = useBuilder((s) => s.canUndo);
  const hasLessons = useBuilder((s) => s.course.doc.modules.some((m) => m.lessons.length > 0));
  const [busy, setBusy] = useState(false);

  const publish = async () => {
    if (!live && !canPublish(publishProblems(store.doc, store.state.course.info))) return onIncomplete();
    const missing = missingFacts(store.doc.facts).map((key) => t(key));
    const yes = await env.ask(
      live
        ? { title: t("builder.unpublish.title"), body: t("builder.unpublish.body"), yes: t("builder.unpublish.yes") }
        : { title: t("builder.publish.title"), body: t(missing.length ? "builder.publish.missing" : "builder.publish.body"), points: missing, yes: t("builder.publish.yes") },
    );
    if (!yes) return;
    setBusy(true);
    const r = await store.alone(() => setPublishedAction(store.id, !live)).catch(() => null);
    setBusy(false);
    if (!r) return env.toast({ text: t("builder.failed") });
    if (!r.ok) return env.toast({ text: env.error(r.error) });
    store.setPublished(live ? "DRAFT" : "PUBLISHED", r.revision);
    env.toast({ text: t(live ? "builder.unpublish.done" : "builder.publish.done") });
  };

  return (
    <header className="bg-white p-4 tb:px-6">
      <Link href="/admin/courses" className="-ml-1 inline-flex min-h-11 items-center gap-2 px-1 text-[15px] font-medium text-brand-600 hover:text-brand-700"><Icon name="arrowLeft" className="h-4 w-4" />{t("builder.all")}</Link>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-[14rem] flex-1 basis-[22rem]">
          <Name id="course-name" value={title} max={LIMITS.title} label={t("builder.course.name")} placeholder={t("builder.course.nameHint")} className="jost text-[28px] normal-case tb:text-[34px]" onChange={(v) => store.change({ ...store.doc, facts: { ...store.doc.facts, title: v } }, "title")} />
          {title.trim() ? null : <p className="text-[15px] text-rose-700">{t("builder.course.needName")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          <span className={`flex h-8 items-center gap-2 px-2.5 text-[15px] font-medium ${live ? "bg-emerald-50 text-emerald-800" : "bg-paper text-slate-700"}`}><span aria-hidden="true" className={`h-2 w-2 rounded-full ${live ? "bg-emerald-600" : "bg-slate-400"}`} />{t(live ? "builder.state.live" : "builder.state.draft")}</span>
          <SaveNote className="px-1" />
          <button type="button" onClick={() => store.undo()} disabled={!canUndo} title="Ctrl+Z" className={QUIET}>{t("builder.undo")}</button>
          {hasLessons ? <a href={live ? `/courses/${encodeURIComponent(slug)}` : `/learn/${encodeURIComponent(slug)}`} target="_blank" rel="noopener" className={QUIET}>{t("builder.look")}</a> : null}
          <button type="button" disabled={busy} onClick={() => void publish()} className={`${live ? "btn-light border-slate-300!" : "btn-gloss"} min-h-11! cursor-pointer disabled:opacity-60`}>{t(live ? "builder.unpublish" : "builder.publish")}</button>
        </div>
      </div>
    </header>
  );
}

/** Stays in sight wherever the trainer is while something could not be saved. */
function Trouble() {
  const { store, t } = useEnv();
  const save = useBuilder((s) => s.save);
  const [failed, setFailed] = useState(false);
  if (save !== "failed" && save !== "conflict") return null;
  const conflict = save === "conflict";
  return (
    <div role="alert" className="pointer-events-auto w-full max-w-[26rem] border-l-4 border-rose-600 bg-white p-4 shadow-lift tb:self-end tb:px-6">
      <h2 className="text-[17px] font-medium">{t(conflict ? "builder.conflict.title" : "builder.save.failed")}</h2>
      <p className="mt-1 text-[15px] text-slate-700">{t(failed ? "builder.failed" : conflict ? "builder.conflict.body" : "builder.save.failedHint")}</p>
      <button type="button" onClick={() => void (conflict ? store.reload() : store.flush()).then((ok) => setFailed(!ok))} className="btn-gloss mt-3">{t(conflict ? "builder.conflict.reload" : "builder.retry")}</button>
    </div>
  );
}
