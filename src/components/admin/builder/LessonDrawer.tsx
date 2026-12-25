"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { LESSON_BLOCKS, type LessonBlockKind } from "@/lib/lesson-blocks";
import { setLessonMinutesAction } from "@/server/builder/actions";
import { EMPTY_INFO, findLesson, hasContent, LIMITS, patchLesson } from "@/server/builder/model";
import { AddMenu, BLOCK, FIELD, HIT, Name, NumberField, Sheet, Switch } from "./bits";
import { useBuilder, useEnv, type BuilderKey } from "./context";
import { placeBlock, removeBlock } from "./editing";
import { FileEditor } from "./FileEditor";
import { LiveEditor } from "./LiveEditor";
import { PracticeEditor } from "./PracticeEditor";
import { QuizEditor } from "./QuizEditor";
import { SaveNote } from "./SaveNote";
import { TextEditor } from "./TextEditor";
import { VideoEditor } from "./VideoEditor";

const HELP: Record<LessonBlockKind, BuilderKey> = {
  VIDEO: "builder.help.video",
  TEXT: "builder.help.text",
  QUIZ: "builder.help.quiz",
  PRACTICE: "builder.help.practice",
  FILE: "builder.help.file",
  LIVE: "builder.help.live",
};

/** One lesson with everything in it, over the list. */
export function LessonDrawer({ lessonId, kind, onGo, onClose, children }: { lessonId: string; kind: LessonBlockKind | null; onGo: (lessonId: string, kind?: LessonBlockKind) => void; onClose: () => void; children: React.ReactNode }) {
  const env = useEnv();
  const { store, t, num } = env;
  const doc = useBuilder((s) => s.course.doc);
  const epoch = useBuilder((s) => s.epoch);
  const data = useBuilder((s) => s.lessons[lessonId]);
  const info = useBuilder((s) => s.course.info[lessonId]) ?? EMPTY_INFO;
  const drafts = useBuilder((s) => s.drafts);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let gone = false;
    void store.openLesson(lessonId).then((ok) => !gone && setFailed(!ok));
    return () => {
      gone = true;
    };
  }, [store, lessonId, round, epoch]);

  // The buttons above the text stick right below this header, however high it is.
  const head = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const watch = new ResizeObserver(() => el.parentElement?.style.setProperty("--head", `${el.offsetHeight}px`));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const at = findLesson(doc, lessonId);
  if (!at) return null;
  const { lesson, module } = at;
  const active = kind && lesson.blocks.includes(kind) ? kind : (lesson.blocks[0] ?? null);
  const missing = LESSON_BLOCKS.filter((k) => !lesson.blocks.includes(k));
  const order = doc.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const here = order.indexOf(lessonId);
  const add = (k: LessonBlockKind) => {
    placeBlock(env, lessonId, k);
    onGo(lessonId, k);
  };
  const wide = active === "TEXT" ? "tb:max-w-[min(78rem,94vw)]" : "tb:max-w-[min(46rem,94vw)]";

  return (
    <Sheet side label={t("builder.drawer.label", { name: lesson.title || t("builder.lesson.unnamed") })} onClose={onClose} className={wide}>
      {/* On phones the header scrolls away, so that a long text has the whole screen; only the cross stays. */}
      <header ref={head} className="z-20 bg-white shadow-card tb:sticky tb:top-0">
        <div className="flex items-start gap-1 pl-4 pr-14 pt-3 tb:pl-7 tb:pr-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] text-slate-600">{t("builder.drawer.where", { n: num(doc.modules.indexOf(module) + 1), name: module.title || t("builder.module.unnamed") })}</p>
            <Name
              id={`drawer-${lessonId}`}
              value={lesson.title}
              max={LIMITS.title}
              label={t("builder.lesson.name")}
              placeholder={t("builder.lesson.name")}
              className="jost text-[25px] normal-case tb:text-[30px]"
              onChange={(title) => store.change(patchLesson(store.doc, lessonId, { title }), `title:${lessonId}`)}
            />
          </div>
          <button type="button" data-focus="" aria-label={t("builder.close")} onClick={onClose} className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center bg-white text-slate-600 hover:text-brand-600 max-tb:fixed max-tb:right-0 max-tb:top-0 max-tb:z-30">
            <Icon name="close" className="h-6 w-6" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3 pt-2 tb:px-7" role="group" aria-label={t("builder.drawer.blocks")}>
          {lesson.blocks.map((k) => {
            const full = hasContent(info)[k] && !(k === "VIDEO" && info.video?.status === "UPLOADING");
            const unfinished = drafts[`${lessonId}/${k}`]?.input === null;
            return (
              <button key={k} type="button" aria-pressed={k === active} onClick={() => onGo(lessonId, k)} className={`flex h-11 cursor-pointer items-center gap-2 border px-3.5 text-[16px] font-medium ${k === active ? "border-ink bg-ink text-white" : full ? "border-transparent bg-paper text-slate-800 hover:text-brand-600" : "border-dashed border-slate-400 text-slate-600 hover:text-brand-600"}`}>
                <Icon name={BLOCK[k].icon} className="h-4 w-4" />
                {t(BLOCK[k].label)}
                {!full || unfinished ? <span className="text-[14px] font-normal opacity-75">· {t("builder.chip.empty")}</span> : null}
              </button>
            );
          })}
          {missing.length > 0 ? (
            <AddMenu kinds={missing} label={t("builder.lesson.add", { name: lesson.title })} className={`flex h-11 cursor-pointer items-center gap-1.5 px-3 text-[16px] font-medium text-brand-600 hover:bg-brand-50 ${HIT}`} onPick={add}>
              <Icon name="plus" className="h-4 w-4" />
              {t("builder.add")}
            </AddMenu>
          ) : null}
          <SaveNote className="ml-auto" />
        </div>
      </header>

      <div className="px-4 pb-24 pt-5 tb:px-7">
        {!active ? (
          <section>
            <h2 className="jost text-[26px] normal-case">{t("builder.drawer.pick")}</h2>
            <ul className="mt-4 grid gap-2 tb:grid-cols-2">
              {LESSON_BLOCKS.map((k) => (
                <li key={k}>
                  <button type="button" onClick={() => add(k)} className="flex h-full w-full cursor-pointer items-start gap-3 bg-white p-4 text-left hover:outline-2 hover:outline-brand-600">
                    <Icon name={BLOCK[k].icon} className="mt-1 h-5 w-5 text-brand-600" />
                    <span>
                      <span className="block text-[17px] font-medium">{t(BLOCK[k].label)}</span>
                      <span className="block text-[15px] leading-snug text-slate-600">{t(HELP[k])}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : data ? (
          <section key={`${lessonId}/${active}/${epoch}`} aria-label={t(BLOCK[active].label)}>
            {active === "VIDEO" ? <VideoEditor lessonId={lessonId} /> : null}
            {active === "TEXT" ? <TextEditor lessonId={lessonId} text={data.text.data} /> : null}
            {active === "QUIZ" ? <QuizEditor lessonId={lessonId} quiz={data.quiz.data} /> : null}
            {active === "PRACTICE" ? <PracticeEditor lessonId={lessonId} practice={data.practice.data} /> : null}
            {active === "FILE" ? <FileEditor lessonId={lessonId} files={data.files} /> : null}
            {active === "LIVE" ? <LiveEditor lessonId={lessonId} sessions={data.live} /> : null}
          </section>
        ) : failed ? (
          <div role="alert" className="border-l-4 border-rose-600 bg-white p-5">
            <p className="text-[16px]">{t("builder.drawer.failed")}</p>
            <button type="button" onClick={() => setRound(round + 1)} className="btn-gloss mt-4">{t("builder.retry")}</button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-[16px] text-slate-600">{t("builder.loading")}</p>
        )}

        <section aria-label={t("builder.drawer.settings")} className="mt-8 grid gap-5 bg-white p-5 tb:grid-cols-[minmax(0,1fr)_auto] tb:gap-10">
          <label className="block tb:col-span-2">
            <span className="mb-1.5 block text-[15px] font-medium">{t("builder.intro.label")}</span>
            <textarea rows={2} value={lesson.intro} maxLength={500} placeholder={t("builder.intro.hint")} onChange={(e) => store.change(patchLesson(store.doc, lessonId, { intro: e.target.value }), `intro:${lessonId}`)} className={`${FIELD} resize-none [field-sizing:content]`} />
          </label>
          <Switch on={lesson.isFreePreview} label={t("builder.free.label")} hint={t("builder.free.hint")} onChange={(isFreePreview) => store.change(patchLesson(store.doc, lessonId, { isFreePreview }))} />
          <Minutes key={lessonId} lessonId={lessonId} durationSec={info.durationSec} fromVideo={info.video?.durationSec ?? null} />
        </section>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap">
            <button type="button" disabled={here <= 0} onClick={() => onGo(order[here - 1]!)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 pr-4 text-[15px] font-medium text-brand-600 disabled:cursor-default disabled:text-slate-400"><Icon name="arrowLeft" className="h-4 w-4" />{t("builder.drawer.previous")}</button>
            <button type="button" disabled={here >= order.length - 1} onClick={() => onGo(order[here + 1]!)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-3 text-[15px] font-medium text-brand-600 disabled:cursor-default disabled:text-slate-400">{t("builder.drawer.next")}<Icon name="arrowRight" className="h-4 w-4" /></button>
          </span>
          {active ? <button type="button" onClick={() => void removeBlock(env, lessonId, active)} className="min-h-11 cursor-pointer px-3 text-[15px] font-medium text-rose-700 hover:bg-rose-50">{t("builder.block.remove", { what: t(BLOCK[active].label) })}</button> : null}
        </div>
      </div>
      {children}
    </Sheet>
  );
}

/** How long a lesson takes. A video fills it in by itself; the trainer may say something else. */
function Minutes({ lessonId, durationSec, fromVideo }: { lessonId: string; durationSec: number | null; fromVideo: number | null }) {
  const env = useEnv();
  const { store, t } = env;
  const [wanted, setWanted] = useState<{ minutes: number | null } | null>(null);
  const round = (sec: number | null) => (sec === null ? null : Math.max(1, Math.round(sec / 60)));

  useEffect(() => {
    if (!wanted) return;
    const timer = setTimeout(async () => {
      const r = await store.alone(() => setLessonMinutesAction(lessonId, wanted.minutes)).catch(() => null);
      if (r?.ok) store.setInfo(lessonId, { durationSec: r.durationSec });
      else env.toast({ text: t("builder.failed") });
      setWanted(null);
    }, 600);
    return () => clearTimeout(timer);
  }, [wanted, lessonId, store, env, t]);

  return (
    <div>
      <NumberField label={t("builder.minutes.label")} unit={t("builder.minutes.unit")} min={1} max={1440} value={wanted ? wanted.minutes : round(durationSec)} onChange={(minutes) => setWanted({ minutes })} />
      <p className="mt-1.5 max-w-[15rem] text-[15px] leading-snug text-slate-600">{t(fromVideo ? "builder.minutes.video" : "builder.minutes.hint")}</p>
    </div>
  );
}
