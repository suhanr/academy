"use client";

import { memo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Grip, type Drag } from "@/components/ui/dnd";
import { LESSON_BLOCKS, type LessonBlockKind } from "@/lib/lesson-blocks";
import { EMPTY_INFO, hasContent, LIMITS, patchLesson, type BuilderLesson } from "@/server/builder/model";
import { AddMenu, BLOCK, hasFiles, HIT, Name, Trash } from "./bits";
import { useBuilder, useEnv } from "./context";
import { deleteLesson, gripId, nameId, placeBlock, takeFiles } from "./editing";

export type Grab = (d: Drag) => (e: PointerEvent) => void;

/** One block of a lesson: solid when there is something in it, dashed while it is empty. */
function Chip({ lesson, kind, onOpen }: { lesson: BuilderLesson; kind: LessonBlockKind; onOpen: () => void }) {
  const { t, num } = useEnv();
  const info = useBuilder((s) => s.course.info[lesson.id]) ?? EMPTY_INFO;
  const upload = useBuilder((s) => s.uploads.find((u) => u.lessonId === lesson.id && u.kind === kind));
  const video = kind === "VIDEO" ? info.video : null;
  const failed = upload?.state === "failed" || video?.status === "FAILED";
  const full = hasContent(info)[kind] && video?.status !== "UPLOADING";
  const state = failed
    ? t("builder.chip.failed")
    : upload
      ? upload.state === "waiting" ? t("builder.chip.waiting") : `${num(upload.percent)}%`
      : video?.status === "PROCESSING"
        ? t("builder.chip.processing")
        : full
          ? ""
          : t("builder.chip.empty");
  const look = failed ? "bg-rose-50 text-rose-700 border-rose-300" : full || upload ? "bg-white text-slate-800 border-transparent" : "border-dashed border-slate-400 text-slate-700 bg-transparent";
  return (
    <button type="button" onClick={onOpen} aria-label={t("builder.chip.open", { what: t(BLOCK[kind].label), state, name: lesson.title || t("builder.lesson.unnamed") })} className={`flex h-8 cursor-pointer items-center gap-1.5 overflow-visible border px-2.5 text-[15px] whitespace-nowrap hover:border-brand-600 hover:text-brand-700 ${HIT} ${look}`}>
      <Icon name={BLOCK[kind].icon} className={`h-3.5 w-3.5 ${failed ? "" : "text-brand-600"}`} />
      {t(BLOCK[kind].label)}
      {state ? <span className={failed ? "" : "text-slate-500"}>· {state}</span> : null}
      {upload && !failed ? <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-200"><span className="block h-full bg-brand-600 transition-[width] motion-reduce:transition-none" style={{ width: `${upload.percent}%` }} /></span> : null}
    </button>
  );
}

export const LessonRow = memo(function LessonRow({
  lesson, moduleId, fresh, line, dim, target, grab, onStep, onOpen, onNext,
}: {
  lesson: BuilderLesson;
  moduleId: string;
  /** Just added: Enter in its name goes on with the next lesson. */
  fresh: boolean;
  /** Where the lesson being dragged would land, seen from this row. */
  line: "before" | "after" | null;
  dim: boolean;
  /** A block is being held over this lesson. */
  target: boolean;
  grab: Grab;
  onStep: (lessonId: string, by: 1 | -1) => void;
  onOpen: (lessonId: string, kind?: LessonBlockKind) => void;
  onNext: (moduleId: string, lessonId: string) => void;
}) {
  const env = useEnv();
  const { store, t } = env;
  const [filesOver, setFilesOver] = useState(false);
  const name = lesson.title.trim() || t("builder.lesson.unnamed");
  const missing = LESSON_BLOCKS.filter((k) => !lesson.blocks.includes(k));

  const onGripKey = (e: KeyboardEvent) => {
    const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    onStep(lesson.id, by);
  };

  return (
    <li data-row="lesson" className={`relative bg-paper ${dim ? "opacity-40" : ""}`}>
      {line ? <span className={`pointer-events-none absolute inset-x-0 z-10 h-[3px] bg-brand-600 ${line === "before" ? "-top-[3px]" : "-bottom-[3px]"}`} /> : null}
      <div
        data-list={lesson.id}
        data-accepts="block"
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setFilesOver(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setFilesOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setFilesOver(false);
          void takeFiles(env, lesson.id, [...e.dataTransfer.files]);
        }}
        className={`flex items-stretch max-tb:flex-wrap ${target || filesOver ? "bg-brand-100 outline-2 outline-brand-600" : ""}`}
      >
        <Grip id={gripId(lesson.id)} label={t("builder.lesson.move", { name })} className="min-h-12" onPointerDown={grab({ kind: "lesson", id: lesson.id, label: name })} onKeyDown={onGripKey} />
        <Name
          id={nameId(lesson.id)}
          value={lesson.title}
          max={LIMITS.title}
          label={t("builder.lesson.name")}
          placeholder={t("builder.lesson.name")}
          className="self-center text-[17px] tb:min-w-[11rem]"
          onChange={(title) => store.change(patchLesson(store.doc, lesson.id, { title }), `title:${lesson.id}`)}
          onEnter={fresh ? () => onNext(moduleId, lesson.id) : undefined}
        />
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-3 max-tb:order-last max-tb:w-full max-tb:pb-3 max-tb:pl-9 max-tb:pr-2 tb:justify-end tb:py-2 tb:pl-3">
          {lesson.blocks.map((k) => <Chip key={k} lesson={lesson} kind={k} onOpen={() => onOpen(lesson.id, k)} />)}
          {missing.length > 0 ? (
            <AddMenu
              kinds={missing}
              label={t("builder.lesson.add", { name })}
              className={`grid h-8 cursor-pointer place-items-center px-2.5 text-[15px] font-medium ${HIT} ${lesson.blocks.length ? "bg-white text-brand-600 hover:bg-brand-600 hover:text-white" : "bg-brand-600 text-white hover:bg-brand-700"}`}
              onPick={(k) => {
                placeBlock(env, lesson.id, k);
                onOpen(lesson.id, k);
              }}
            >
              {lesson.blocks.length ? <Icon name="plus" className="h-4 w-4" /> : t("builder.lesson.addFirst")}
            </AddMenu>
          ) : null}
          <button
            type="button"
            aria-pressed={lesson.isFreePreview}
            title={t("builder.free.hint")}
            onClick={() => store.change(patchLesson(store.doc, lesson.id, { isFreePreview: !lesson.isFreePreview }))}
            // On phones the switch is inside the lesson; the row only tells that it is on.
            className={`h-8 cursor-pointer px-2.5 text-[15px] font-medium ${HIT} ${lesson.isFreePreview ? "bg-ink text-white" : "text-slate-600 hover:text-slate-950 max-tb:hidden"}`}
          >
            {t(lesson.isFreePreview ? "builder.free.on" : "builder.free.off")}
          </button>
        </div>
        <div className="flex shrink-0 items-center pr-1 max-tb:pt-0.5">
          <Trash label={t("builder.lesson.delete", { name })} onClick={() => void deleteLesson(env, lesson.id)} className="tb:w-8" />
          <button type="button" onClick={() => onOpen(lesson.id)} aria-label={t("builder.lesson.open", { name })} title={t("builder.lesson.open", { name })} className="grid h-11 w-10 cursor-pointer tb:w-8 place-items-center text-slate-500 hover:text-brand-600">
            <Icon name="chevronRight" className="h-5 w-5" />
          </button>
        </div>
      </div>
    </li>
  );
});
