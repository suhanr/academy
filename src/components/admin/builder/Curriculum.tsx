"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Grip, useDnd, type Drag, type Drop } from "@/components/ui/dnd";
import { LESSON_BLOCKS, type LessonBlockKind } from "@/lib/lesson-blocks";
import { findLesson, LIMITS, moveLesson, moveModule, patchModule, type BuilderModule } from "@/server/builder/model";
import { BLOCK, Name, Trash } from "./bits";
import { useBuilder, useEnv } from "./context";
import { addLesson, addModule, deleteLesson, deleteModule, gripId, nameId, placeBlock } from "./editing";
import { LessonRow, type Grab } from "./Lesson";

/** How long a drag rests on a closed module before it opens. */
const SPRING_MS = 600;

type RowActions = {
  grab: Grab;
  onStep: (lessonId: string, by: 1 | -1) => void;
  onOpen: (lessonId: string, kind?: LessonBlockKind) => void;
  onNext: (moduleId: string, lessonId: string) => void;
  onAdd: (moduleId: string) => void;
  onToggle: (moduleId: string) => void;
  onStepModule: (moduleId: string, by: 1 | -1) => void;
};

const ModuleCard = memo(function ModuleCard({
  module, index, open, fresh, line, dim, held, gap, blockOver, dragId, actions,
}: {
  module: BuilderModule;
  index: number;
  open: boolean;
  fresh: ReadonlySet<string>;
  line: "before" | "after" | null;
  dim: boolean;
  /** Something is being held over this closed module. */
  held: boolean;
  /** The gap a dragged lesson would go into here. */
  gap: number | null;
  /** The lesson of this module that a dragged block is over. */
  blockOver: string | null;
  dragId: string | null;
  actions: RowActions;
}) {
  const env = useEnv();
  const { store, t, num } = env;
  const { id, lessons } = module;
  const name = module.title.trim() || t("builder.module.unnamed");
  const last = lessons.length - 1;

  const onGripKey = (e: KeyboardEvent) => {
    const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    actions.onStepModule(id, by);
  };

  return (
    <li data-row="module" data-module={id} className={`relative bg-white ${dim ? "opacity-40" : ""}`}>
      {line ? <span className={`pointer-events-none absolute inset-x-0 z-10 h-[3px] bg-brand-600 ${line === "before" ? "-top-[8px]" : "-bottom-[8px]"}`} /> : null}
      <div data-list={id} data-accepts="lesson">
        <div className={`flex min-h-14 items-stretch ${held ? "bg-brand-100" : ""}`}>
          <Grip id={gripId(id)} label={t("builder.module.move", { name })} onPointerDown={actions.grab({ kind: "module", id, label: name })} onKeyDown={onGripKey} />
          <span className="pr-3 pt-3 text-[17px] font-semibold text-brand-600">{num(index + 1)}</span>
          <div className="min-w-0 flex-1 py-1.5">
            <Name
              id={nameId(id)}
              value={module.title}
              max={LIMITS.title}
              label={t("builder.module.name")}
              placeholder={t("builder.module.name")}
              className="text-[19px] font-medium"
              onChange={(title) => store.change(patchModule(store.doc, id, { title }), `title:${id}`)}
              onEnter={fresh.has(id) && lessons.length === 0 ? () => actions.onAdd(id) : undefined}
            />
            {open || module.subtitle ? (
              <Name
                id={`sub-${id}`}
                value={module.subtitle}
                max={LIMITS.title}
                label={t("builder.module.subtitle")}
                placeholder={t("builder.module.subtitleHint")}
                className="text-[15px] text-slate-600"
                onChange={(subtitle) => store.change(patchModule(store.doc, id, { subtitle }), `subtitle:${id}`)}
              />
            ) : null}
          </div>
          <span className="hidden whitespace-nowrap px-3 pt-3.5 text-[15px] text-slate-600 tb:inline">{t("builder.module.count", { n: lessons.length })}</span>
          <Trash label={t("builder.module.delete", { name })} onClick={() => void deleteModule(env, id)} className="mt-1.5 self-start!" />
          <button type="button" aria-expanded={open} aria-label={t(open ? "builder.module.fold" : "builder.module.unfold", { name })} onClick={() => actions.onToggle(id)} className="mt-1.5 grid h-11 w-12 cursor-pointer place-items-center self-start text-slate-500 hover:text-brand-600">
            <Icon name="chevronDown" className={`h-5 w-5 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
        {open ? (
          <ul className="space-y-1 px-2 pb-2 tb:pl-9">
            {lessons.map((l, i) => (
              <LessonRow
                key={l.id}
                lesson={l}
                moduleId={id}
                fresh={fresh.has(l.id)}
                line={gap === i ? "before" : gap === i + 1 && i === last ? "after" : null}
                dim={dragId === l.id}
                target={blockOver === l.id}
                grab={actions.grab}
                onStep={actions.onStep}
                onOpen={actions.onOpen}
                onNext={actions.onNext}
              />
            ))}
            <li className="relative">
              {gap === 0 && last < 0 ? <span className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-brand-600" /> : null}
              <button type="button" id={`add-${id}`} onClick={() => actions.onAdd(id)} className="flex h-12 w-full cursor-pointer items-center gap-2 px-3 text-[16px] font-medium text-brand-600 hover:bg-brand-50">
                <Icon name="plus" className="h-4 w-4" />
                {t("builder.lesson.new")}
              </button>
            </li>
          </ul>
        ) : null}
      </div>
    </li>
  );
});

/** The course as a list of modules and lessons that can be dragged, renamed and filled in place. */
export function Curriculum({ closed, setClosed, onOpen }: { closed: ReadonlySet<string>; setClosed: (change: (closed: ReadonlySet<string>) => ReadonlySet<string>) => void; onOpen: (lessonId: string, kind?: LessonBlockKind) => void }) {
  const env = useEnv();
  const { store, t, num } = env;
  const modules = useBuilder((s) => s.course.doc.modules);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [news, setNews] = useState("");
  const pointer = useRef({ x: 0, y: 0 });

  const reveal = useCallback((moduleId: string) => setClosed((c) => (c.has(moduleId) ? new Set([...c].filter((x) => x !== moduleId)) : c)), [setClosed]);

  const drop = (d: Drag, to: Drop) => {
    // The bars at the top cover part of the list. What the pointer cannot see, it must not change.
    const top = document.elementFromPoint(pointer.current.x, pointer.current.y);
    if (!top?.closest(`[data-list="${to.list}"]`)) return;
    if (d.kind === "module") store.change(moveModule(store.doc, d.id, to.index));
    if (d.kind === "lesson") {
      const target = store.doc.modules.find((m) => m.id === to.list);
      const folded = !document.getElementById(`add-${to.list}`);
      store.change(moveLesson(store.doc, d.id, to.list, folded ? (target?.lessons.length ?? 0) : to.index));
      reveal(to.list);
    }
    if (d.kind === "block" && !placeBlock(env, to.list, d.id as LessonBlockKind)) env.toast({ text: t("builder.block.already", { what: d.label }) });
  };
  const { start, drag, over, ghost } = useDnd(drop);
  // `drop` reads everything from the store, so the first `start` stays right and the rows keep still.
  const [grab] = useState<Grab>(() => start);

  // A drag that rests on a closed module opens it.
  const [resting, setResting] = useState<string | null>(null);
  const kind = drag?.kind;
  const x = drag?.x;
  const y = drag?.y;
  useEffect(() => {
    if (x === undefined || y === undefined || kind === "module") return setResting(null);
    pointer.current = { x, y };
    const id = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-module]")?.dataset.module ?? null;
    setResting(id && closed.has(id) ? id : null);
  }, [kind, x, y, closed]);
  useEffect(() => {
    if (kind === "module" && x !== undefined && y !== undefined) pointer.current = { x, y };
  }, [kind, x, y]);
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => reveal(resting), SPRING_MS);
    return () => clearTimeout(timer);
  }, [resting, reveal]);

  /** After a move with the keyboard: say where it went and keep the grip under the finger. */
  const settle = useCallback((id: string, text: string) => {
    setNews(text);
    requestAnimationFrame(() => {
      const grip = document.getElementById(gripId(id));
      grip?.focus({ preventScroll: true });
      grip?.scrollIntoView({ block: "nearest" });
    });
  }, []);

  const [actions] = useState<Omit<RowActions, "onOpen">>(() => ({
    grab,
    onStep(lessonId, by) {
      const at = findLesson(store.doc, lessonId);
      if (!at) return;
      const m = store.doc.modules.indexOf(at.module);
      const inside = by < 0 ? at.index > 0 : at.index < at.module.lessons.length - 1;
      const target = inside ? at.module : store.doc.modules[m + by];
      if (!target) return;
      const gap = inside ? (by < 0 ? at.index - 1 : at.index + 2) : by < 0 ? target.lessons.length : 0;
      reveal(target.id);
      store.change(moveLesson(store.doc, lessonId, target.id, gap));
      const now = findLesson(store.doc, lessonId)!;
      settle(lessonId, t("builder.lesson.movedTo", { module: num(store.doc.modules.indexOf(now.module) + 1), place: now.index + 1, of: now.module.lessons.length }));
    },
    onStepModule(moduleId, by) {
      const from = store.doc.modules.findIndex((m) => m.id === moduleId);
      if (!store.doc.modules[from + by]) return;
      store.change(moveModule(store.doc, moduleId, by < 0 ? from - 1 : from + 2));
      settle(moduleId, t("builder.module.movedTo", { place: from + by + 1, of: store.doc.modules.length }));
    },
    onAdd(moduleId) {
      reveal(moduleId);
      const id = addLesson(env, moduleId);
      if (id) setFresh((f) => new Set(f).add(id));
    },
    onNext(moduleId, lessonId) {
      if (findLesson(store.doc, lessonId)?.lesson.title.trim()) {
        const id = addLesson(env, moduleId, lessonId);
        if (id) setFresh((f) => new Set(f).add(id));
        return;
      }
      // Enter on an empty name: done with adding.
      if (!store.holds(lessonId)) void deleteLesson({ ...env, toast: () => {} }, lessonId);
      document.getElementById(`add-${moduleId}`)?.focus();
    },
    onToggle: (moduleId) => setClosed((c) => (c.has(moduleId) ? new Set([...c].filter((v) => v !== moduleId)) : new Set(c).add(moduleId))),
  }));
  const all = useMemo(() => ({ ...actions, onOpen }), [actions, onOpen]);

  return (
    <section aria-label={t("builder.tab.lessons")} className="min-w-0">
      {ghost}
      <p className="sr-only" role="status">{news}</p>
      {/* While something is dragged, the bar swallows a drop: letting go here means "never mind". */}
      <div className="sticky top-16 z-20 grid grid-cols-6 gap-1 bg-ink p-1.5 tb:gap-2 tb:p-2.5" role="group" aria-label={t("builder.palette")}>
        {LESSON_BLOCKS.map((b) => (
          <button key={b} type="button" onPointerDown={grab({ kind: "block", id: b, label: t(BLOCK[b].label) })} onClick={() => env.toast({ text: t("builder.palette.how", { what: t(BLOCK[b].label) }) })} className="flex h-14 min-w-0 cursor-grab touch-none select-none flex-col items-center justify-center gap-1 whitespace-nowrap bg-white/12 px-1 text-[13px] font-medium text-white hover:bg-brand-600 active:cursor-grabbing tb:h-11 tb:flex-row tb:gap-2 tb:text-[15px]">
            <Icon name={BLOCK[b].icon} className="h-4 w-4" />
            {t(BLOCK[b].label)}
          </button>
        ))}
      </div>
      {modules.length === 0 ? (
        <div className="mt-3 bg-white p-6 tb:p-10">
          <h2 className="jost text-[28px] normal-case">{t("builder.empty.title")}</h2>
          <p className="mt-2 max-w-[36rem] text-[16px] text-slate-700">{t("builder.empty.body")}</p>
        </div>
      ) : (
        <ol data-list="modules" data-accepts="module" className="mt-3 space-y-3">
          {modules.map((m, i) => {
            const open = !closed.has(m.id);
            const gap = drag?.kind === "module" && over?.list === "modules" ? over.index : null;
            const lessonGap = drag?.kind === "lesson" && over?.list === m.id ? over.index : null;
            const blockOver = drag?.kind === "block" && over && m.lessons.some((l) => l.id === over.list) ? over.list : null;
            return (
              <ModuleCard
                key={m.id}
                module={m}
                index={i}
                open={open}
                fresh={fresh}
                line={gap === i ? "before" : gap === i + 1 && i === modules.length - 1 ? "after" : null}
                dim={drag?.kind === "module" && drag.id === m.id}
                held={!open && (lessonGap !== null || resting === m.id)}
                gap={lessonGap}
                blockOver={blockOver}
                dragId={drag?.kind === "lesson" && m.lessons.some((l) => l.id === drag.id) ? drag.id : null}
                actions={all}
              />
            );
          })}
        </ol>
      )}
      <button
        type="button"
        onClick={() => {
          const id = addModule(env);
          if (id) setFresh((f) => new Set(f).add(id));
        }}
        className="mt-3 flex h-14 w-full cursor-pointer items-center justify-center gap-2 border-2 border-dashed border-slate-300 text-[17px] font-medium text-brand-600 hover:border-brand-600"
      >
        <Icon name="plus" className="h-5 w-5" />
        {t("builder.module.new")}
      </button>
    </section>
  );
}
