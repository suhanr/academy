"use client";

import { useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Grip, move, useDnd } from "@/components/ui/dnd";
import { PRACTICE_KINDS, type PracticeKindKey } from "@/lib/practice";
import type { PracticeData } from "@/server/builder/content";
import { FIELD, NumberField, QUIET, Trash } from "./bits";
import { useBuilder, useEnv, type BuilderKey } from "./context";
import { contentOf, practiceForm, practiceInput, practiceProblem, type PracticeForm, type PracticeProblem } from "./practice-form";
import { TryPractice } from "./TryPractice";

const KINDS: Record<PracticeKindKey, { title: BuilderKey; example: BuilderKey; icon: IconName }> = {
  ORDER: { title: "builder.practice.order", example: "builder.practice.orderExample", icon: "layers" },
  SORT: { title: "builder.practice.sort", example: "builder.practice.sortExample", icon: "dashboard" },
  WRITE: { title: "builder.practice.write", example: "builder.practice.writeExample", icon: "file" },
};
const PROBLEM: Record<PracticeProblem, BuilderKey> = {
  title: "builder.practice.needTitle",
  order: "builder.practice.needOrder",
  groups: "builder.practice.needGroups",
  items: "builder.practice.needItems",
  task: "builder.practice.needTask",
  checklist: "builder.practice.needChecklist",
};

export function PracticeEditor({ lessonId, practice }: { lessonId: string; practice: PracticeData | null }) {
  const { store, t } = useEnv();
  const students = useBuilder((s) => s.course.info[lessonId]?.students ?? 0);
  const [form, setForm] = useState(() => (store.state.drafts[`${lessonId}/PRACTICE`]?.form as PracticeForm | undefined) ?? practiceForm(practice));
  const [trying, setTrying] = useState(0);
  const change = (patch: Partial<PracticeForm>) => {
    const next = { ...form, ...patch };
    setForm(next);
    store.edit(lessonId, "PRACTICE", next, practiceInput(next));
  };
  const problem = form.kind ? practiceProblem(form) : null;
  const content = form.kind && !problem ? contentOf(form) : null;

  return (
    <div className="space-y-3">
      {students > 0 ? <p className="bg-white p-4 text-[15px] text-slate-700">{t("builder.keepsPass")}</p> : null}
      <div role="radiogroup" aria-label={t("builder.practice.kind")} className="grid gap-2 tb:grid-cols-3">
        {PRACTICE_KINDS.map((k) => {
          const on = form.kind === k;
          return (
            <button key={k} type="button" role="radio" aria-checked={on} onClick={() => change({ kind: k })} className={`flex cursor-pointer flex-col gap-1 p-4 text-left ${on ? "bg-ink text-white" : "bg-white hover:outline-2 hover:outline-brand-600"}`}>
              <span className="flex items-center gap-2 text-[17px] font-medium"><Icon name={KINDS[k].icon} className={`h-4 w-4 ${on ? "text-sky" : "text-brand-600"}`} />{t(KINDS[k].title)}</span>
              <span className={`text-[15px] leading-snug ${on ? "text-white/75" : "text-slate-600"}`}>{t(KINDS[k].example)}</span>
            </button>
          );
        })}
      </div>

      {form.kind ? (
        <div className="space-y-6 bg-white p-5">
          <label className="block">
            <span className="mb-1.5 block text-[15px] font-medium">{t("builder.practice.title")}</span>
            <input value={form.title} maxLength={500} placeholder={t("builder.practice.titleHint")} onChange={(e) => change({ title: e.target.value })} className={FIELD} />
          </label>
          {form.kind === "ORDER" ? (
            <div>
              <p className="mb-1.5 text-[15px] font-medium">{t("builder.practice.steps")}</p>
              <p className="mb-2 text-[15px] text-slate-600">{t("builder.practice.stepsHint")}</p>
              <Lines values={form.order} min={2} max={10} numbered label={(n) => t("builder.practice.step", { n })} add={t("builder.practice.stepAdd")} onChange={(order) => change({ order })} />
            </div>
          ) : null}
          {form.kind === "SORT" ? <SortFields form={form} change={change} /> : null}
          {form.kind === "WRITE" ? (
            <>
              <label className="block">
                <span className="mb-1.5 block text-[15px] font-medium">{t("builder.practice.task")}</span>
                <textarea rows={3} value={form.task} maxLength={2000} placeholder={t("builder.practice.taskHint")} onChange={(e) => change({ task: e.target.value })} className={`${FIELD} [field-sizing:content]`} />
              </label>
              <div>
                <p className="mb-1.5 text-[15px] font-medium">{t("builder.practice.checklist")}</p>
                <p className="mb-2 text-[15px] text-slate-600">{t("builder.practice.checklistHint")}</p>
                <Lines values={form.checklist} min={1} max={8} label={(n) => t("builder.practice.check", { n })} add={t("builder.practice.checkAdd")} onChange={(checklist) => change({ checklist })} />
              </div>
              <NumberField label={t("builder.practice.minChars")} unit={t("builder.practice.chars")} min={10} max={2000} value={form.minChars} onChange={(minChars) => change({ minChars })} />
              <label className="block">
                <span className="mb-1.5 block text-[15px] font-medium">{t("builder.practice.sample")}</span>
                <textarea rows={3} value={form.sample} maxLength={3000} placeholder={t("builder.practice.sampleHint")} onChange={(e) => change({ sample: e.target.value })} className={`${FIELD} [field-sizing:content]`} />
              </label>
            </>
          ) : null}
          {form.kind !== "WRITE" ? (
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-medium">{t("builder.practice.hint")}</span>
              <input value={form.hint} maxLength={500} placeholder={t("builder.practice.hintHint")} onChange={(e) => change({ hint: e.target.value })} className={FIELD} />
            </label>
          ) : null}
        </div>
      ) : null}

      {problem ? <p role="status" className="flex items-center gap-2 px-1 text-[15px] text-rose-700"><Icon name="help" className="h-4 w-4" />{t(PROBLEM[problem])}</p> : null}
      {content ? (
        trying ? (
          <TryPractice key={trying} title={form.title} hint={form.hint} content={content} onAgain={() => setTrying(trying + 1)} onClose={() => setTrying(0)} />
        ) : (
          <button type="button" onClick={() => setTrying(1)} className="btn-ink"><Icon name="play" className="h-4 w-4" />{t("builder.practice.try")}</button>
        )
      ) : null}
    </div>
  );
}

/** A list of one-line texts that can be typed one after another, reordered and removed. */
function Lines({ values, min, max, numbered = false, label, add, onChange }: { values: string[]; min: number; max: number; numbered?: boolean; label: (n: number) => string; add: string; onChange: (values: string[]) => void }) {
  const { t, num } = useEnv();
  const [scope] = useState(() => `lines-${Math.random().toString(36).slice(2, 8)}`);
  const focus = (i: number, part: "text" | "grip" = "text") => requestAnimationFrame(() => document.getElementById(`${scope}-${part}-${i}`)?.focus());
  const latest = useDnd((d, to) => onChange(move(values, Number(d.id), to.index)));
  const { start, drag, over, ghost } = latest;
  return (
    <div>
      {ghost}
      <ol data-list={scope} data-accepts={scope} className="space-y-1.5">
        {values.map((v, i) => (
          <li key={i} data-row={scope} className={`relative flex items-center bg-paper ${drag && Number(drag.id) === i ? "opacity-40" : ""}`}>
            {over?.index === i ? <span className="absolute inset-x-0 -top-[4px] h-[3px] bg-brand-600" /> : null}
            {over?.index === i + 1 && i === values.length - 1 ? <span className="absolute inset-x-0 -bottom-[4px] h-[3px] bg-brand-600" /> : null}
            <Grip
              id={`${scope}-grip-${i}`}
              label={t("builder.practice.moveLine", { n: i + 1 })}
              className="min-h-12"
              onPointerDown={start({ kind: scope, id: String(i), label: v.trim() || label(i + 1) })}
              onKeyDown={(e) => {
                const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                if (!by || i + by < 0 || i + by >= values.length) return;
                e.preventDefault();
                onChange(move(values, i, by < 0 ? i - 1 : i + 2));
                focus(i + by, "grip");
              }}
            />
            {numbered ? <span aria-hidden="true" className="w-6 text-[16px] font-semibold text-brand-600">{num(i + 1)}</span> : null}
            <input
              id={`${scope}-text-${i}`}
              value={v}
              maxLength={300}
              aria-label={label(i + 1)}
              placeholder={label(i + 1)}
              onChange={(e) => onChange(values.map((x, k) => (k === i ? e.target.value : x)))}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                if (i === values.length - 1 && values.length < max && v.trim()) onChange([...values, ""]);
                focus(i + 1);
              }}
              className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-slate-400 focus:underline focus:decoration-brand-600 focus:decoration-2 focus:underline-offset-8"
            />
            {values.length > min ? <Trash label={t("builder.practice.removeLine", { n: i + 1 })} onClick={() => onChange(values.filter((_, k) => k !== i))} /> : null}
          </li>
        ))}
      </ol>
      {values.length < max ? (
        <button type="button" onClick={() => { onChange([...values, ""]); focus(values.length); }} className={QUIET}><Icon name="plus" className="h-4 w-4" />{add}</button>
      ) : null}
    </div>
  );
}

function SortFields({ form, change }: { form: PracticeForm; change: (patch: Partial<PracticeForm>) => void }) {
  const { t } = useEnv();
  const { groups, items } = form;
  const setItem = (i: number, patch: Partial<PracticeForm["items"][number]>) => change({ items: items.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const groupName = (i: number) => groups[i]?.trim() || t("builder.practice.group", { n: i + 1 });
  return (
    <>
      <div>
        <p className="mb-1.5 text-[15px] font-medium">{t("builder.practice.groups")}</p>
        <ul className="grid gap-1.5 tb:grid-cols-2">
          {groups.map((g, i) => (
            <li key={i} className="flex items-center">
              <input value={g} maxLength={300} aria-label={t("builder.practice.group", { n: i + 1 })} placeholder={t("builder.practice.group", { n: i + 1 })} onChange={(e) => change({ groups: groups.map((x, k) => (k === i ? e.target.value : x)) })} className={FIELD} />
              {groups.length > 2 ? (
                // Its items go to the first group instead of vanishing with it.
                <Trash label={t("builder.practice.groupRemove", { n: i + 1 })} onClick={() => change({ groups: groups.filter((_, k) => k !== i), items: items.map((x) => ({ ...x, group: x.group === i ? 0 : x.group > i ? x.group - 1 : x.group })) })} />
              ) : null}
            </li>
          ))}
        </ul>
        {groups.length < 4 ? <button type="button" onClick={() => change({ groups: [...groups, ""] })} className={QUIET}><Icon name="plus" className="h-4 w-4" />{t("builder.practice.groupAdd")}</button> : null}
      </div>
      <div>
        <p className="mb-1.5 text-[15px] font-medium">{t("builder.practice.items")}</p>
        <ul className="space-y-2">
          {items.map((x, i) => (
            <li key={i} className="bg-paper p-2">
              <div className="flex items-center gap-1">
                <input value={x.text} maxLength={300} aria-label={t("builder.practice.item", { n: i + 1 })} placeholder={t("builder.practice.item", { n: i + 1 })} onChange={(e) => setItem(i, { text: e.target.value })} className={FIELD} />
                {items.length > 2 ? <Trash label={t("builder.practice.itemRemove", { n: i + 1 })} onClick={() => change({ items: items.filter((_, k) => k !== i) })} /> : null}
              </div>
              <div role="radiogroup" aria-label={t("builder.practice.itemGroup", { n: i + 1 })} className="mt-1.5 flex flex-wrap gap-1.5">
                {groups.map((_, g) => (
                  <button key={g} type="button" role="radio" aria-checked={x.group === g} onClick={() => setItem(i, { group: g })} className={`min-h-11 max-w-full cursor-pointer truncate px-3 text-[15px] font-medium ${x.group === g ? "bg-brand-600 text-white" : "bg-white text-slate-700 hover:text-brand-600"}`}>{groupName(g)}</button>
                ))}
              </div>
              <input value={x.why} maxLength={400} aria-label={t("builder.practice.why", { n: i + 1 })} placeholder={t("builder.practice.whyHint")} onChange={(e) => setItem(i, { why: e.target.value })} className="mt-1 h-11 w-full bg-transparent px-1 text-[15px] outline-none placeholder:text-slate-400 focus:underline focus:decoration-brand-600 focus:decoration-2 focus:underline-offset-8" />
            </li>
          ))}
        </ul>
        {items.length < 14 ? <button type="button" onClick={() => change({ items: [...items, { text: "", group: 0, why: "" }] })} className={QUIET}><Icon name="plus" className="h-4 w-4" />{t("builder.practice.itemAdd")}</button> : null}
      </div>
    </>
  );
}
