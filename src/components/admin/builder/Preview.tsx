"use client";

import { useDeferredValue, type ReactNode } from "react";
import { categoryIcon } from "@/components/ui/category";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon } from "@/components/ui/Icon";
import { formatBdt } from "@/lib/format";
import { canPublish, openPlaces, publishProblems } from "@/server/builder/model";
import { useBuilder, useEnv } from "./context";

/** The course page on a phone, drawn from what is being typed. */
export function Phone() {
  const { t, num, lang } = useEnv();
  const { facts, modules } = useDeferredValue(useBuilder((s) => s.course.doc));
  const theme = useBuilder((s) => s.course.coverTheme);
  return (
    <div className="mx-auto max-w-[17.5rem] rounded-[26px] bg-slate-900 p-2.5">
      <div tabIndex={0} role="region" aria-label={t("builder.phone.label")} className="h-[clamp(17rem,44dvh,27rem)] overflow-y-auto rounded-[18px] bg-ink text-white [scrollbar-width:none]">
        <p className="px-3.5 py-3 text-[13px] font-medium">Shikhi.AI</p>
        <CourseCover theme={theme} icon={categoryIcon(facts.category)} image={facts.thumbnailUrl} />
        <div className="p-3.5">
          <p className="jost text-[25px] font-medium! normal-case leading-[1.2]! break-words">{facts.title || t("builder.course.nameHint")}</p>
          <p className="mt-2 line-clamp-3 text-[13px] leading-snug text-white/75">{facts.summary}</p>
          <p className="mt-3 flex h-10 items-center justify-between bg-white px-3 text-[14px] font-medium text-brand-600"><span>{t("builder.phone.enroll")}</span><span>{facts.priceBdt ? formatBdt(facts.priceBdt, lang) : t("builder.free")}</span></p>
          <ol className="mt-4 border-b border-white/15">
            {modules.map((m, k) => (
              <li key={m.id} className="border-t border-white/15 py-2 text-[14px]">
                <p className="flex gap-2 font-medium"><span className="text-white/55">{num(k + 1)}</span><span className="min-w-0 flex-1 break-words">{m.title || t("builder.module.unnamed")}</span></p>
                {m.lessons.map((l) => (
                  <p key={l.id} className="flex justify-between gap-2 pl-4 pt-1 text-[12.5px] leading-snug text-white/70">
                    <span className="min-w-0 break-words">{l.title || t("builder.lesson.unnamed")}</span>
                    {l.isFreePreview ? <span className="shrink-0 text-sky">{t("builder.free")}</span> : null}
                  </p>
                ))}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/** What the course still needs. Each open point leads to its place. */
export function Checklist({ onLesson, onFacts }: { onLesson: (lessonId: string, what: "name" | "content") => void; onFacts: () => void }) {
  const { t } = useEnv();
  const { doc, info, status } = useDeferredValue(useBuilder((s) => s.course));
  const p = publishProblems(doc, info);
  const open = openPlaces(doc.modules, info);
  const names = new Map(doc.modules.flatMap((m) => m.lessons.map((l) => [l.id, l.title.trim()] as const)));
  const lessons = (ids: string[], what: "name" | "content") =>
    ids.length === 0 ? null : (
      <ul className="mt-1">
        {ids.slice(0, 5).map((id) => (
          <li key={id}><button type="button" onClick={() => onLesson(id, what)} className="min-h-9 max-w-full cursor-pointer truncate text-left text-[15px] text-brand-600 underline underline-offset-4 hover:text-brand-700">{names.get(id) || t("builder.lesson.unnamed")}</button></li>
        ))}
        {ids.length > 5 ? <li className="py-1 text-slate-600">{t("builder.andMore", { n: ids.length - 5 })}</li> : null}
      </ul>
    );
  const wishes = missingFacts(doc.facts);
  return (
    <div className="bg-white p-4 text-[15px]">
      {status === "PUBLISHED" && !canPublish(p) ? <p role="status" className="mb-3 border-l-4 border-amber-500 bg-amber-50 p-3">{t("builder.check.online")}</p> : null}
      <h2 className="text-[16px] font-medium">{t("builder.check.title")}</h2>
      <ul className="mt-2 space-y-2">
        <Point ok={!p.noName}>{t(p.noName ? "builder.check.noName" : "builder.check.name")}</Point>
        <Point ok={!p.noLessons && p.unnamed.length === 0}>{t(p.noLessons ? "builder.check.noLessons" : p.unnamed.length ? "builder.check.unnamed" : "builder.check.names", { n: p.unnamed.length })}{lessons(p.unnamed, "name")}</Point>
        {p.noLessons ? null : <Point ok={p.empty.length === 0}>{t(p.empty.length ? "builder.check.empty" : "builder.check.full", { n: p.empty.length })}{lessons(p.empty, "content")}</Point>}
        {p.processing.length ? <Point ok={false}>{t("builder.check.processing", { n: p.processing.length })}</Point> : null}
      </ul>
      {open.length > 0 ? (
        <details className="group mt-4 border-t border-slate-200 pt-1">
          <summary className="flex min-h-11 items-center justify-between gap-2">
            {t("builder.check.open", { n: open.length })}
            <Icon name="chevronDown" className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <p className="text-slate-600">{t("builder.check.openHint")}</p>
          {lessons(open, "content")}
        </details>
      ) : null}
      {wishes.length > 0 ? (
        <div className="mt-1 border-t border-slate-200 pt-3">
          <p className="text-slate-600">{t("builder.check.wishes")}</p>
          <ul className="mt-1">
            {wishes.map((key) => <li key={key}><button type="button" onClick={onFacts} className="min-h-9 cursor-pointer text-left text-brand-600 underline underline-offset-4 hover:text-brand-700">{t(key)}</button></li>)}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Good to have before publishing, but the course can go online without them. */
export function missingFacts(facts: { priceBdt: number; instructorName: string; thumbnailUrl: string | null }) {
  const missing = [
    [facts.priceBdt === 0, "builder.check.free"],
    [!facts.instructorName.trim(), "builder.check.trainer"],
    [!facts.thumbnailUrl, "builder.check.cover"],
  ] as const;
  return missing.filter(([is]) => is).map(([, key]) => key);
}

function Point({ ok, children }: { ok: boolean; children: ReactNode }) {
  const { t } = useEnv();
  return (
    <li className="flex items-start gap-2.5">
      <Icon name={ok ? "check" : "close"} label={t(ok ? "builder.check.ok" : "builder.check.missing")} className={`mt-1.5 h-4 w-4 ${ok ? "text-brand-600" : "text-rose-600"}`} />
      <span className="min-w-0 flex-1 leading-relaxed">{children}</span>
    </li>
  );
}
