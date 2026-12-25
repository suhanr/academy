"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { uploadToLibrary } from "@/components/admin/media-upload";
import { categoryIcon } from "@/components/ui/category";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon } from "@/components/ui/Icon";
import { CATEGORIES, LEVELS, type LevelKey } from "@/lib/catalog-meta";
import { deleteCourseAction } from "@/server/admin/actions";
import { LIMITS, type Facts as CourseFacts } from "@/server/builder/model";
import { FIELD, QUIET, Switch } from "./bits";
import { digitsOf, useBuilder, useEnv } from "./context";
import { PickImage } from "./PickImage";

const ON_DARK = "block w-full border border-dashed border-white/35 bg-white/5 px-3 py-2 text-white outline-none transition-colors placeholder:text-white/45 hover:border-white/70 focus:border-solid focus:border-white focus:bg-white/10";
const GROW = "resize-none [field-sizing:content]";

/** The course page itself is the form: what stands here is what a visitor reads. */
export function Facts({ onForget }: { onForget: () => void }) {
  const env = useEnv();
  const { store, t, num } = env;
  const facts = useBuilder((s) => s.course.doc.facts);
  const coverTheme = useBuilder((s) => s.course.coverTheme);
  const change = (patch: Partial<CourseFacts>, run = "") => store.change({ ...store.doc, facts: { ...store.doc.facts, ...patch } }, run);
  const text = (key: "summary" | "description" | "outcomes" | "requirements" | "instructorName" | "instructorTitle" | "instructorBio", max: number) => ({
    value: facts[key],
    maxLength: max,
    onChange: (e: { target: { value: string } }) => change({ [key]: e.target.value }, key),
  });

  return (
    <section aria-label={t("builder.tab.facts")} className="min-w-0 space-y-3">
      <div className="bg-ink p-5 text-white tb:p-8">
        <div className="grid items-start gap-6 dt:grid-cols-[1.15fr_1fr]">
          <div className="space-y-4">
            <Labelled label={t("builder.course.name")} dark>
              <textarea rows={2} value={facts.title} maxLength={LIMITS.title} placeholder={t("builder.course.nameHint")} onChange={(e) => change({ title: e.target.value.replace(/\n/g, " ") }, "title")} className={`${ON_DARK} ${GROW} jost text-[32px] normal-case tb:text-[40px]`} />
            </Labelled>
            <Labelled label={t("builder.facts.lead")} dark>
              <textarea rows={3} placeholder={t("builder.facts.leadHint")} {...text("summary", 500)} className={`${ON_DARK} ${GROW} text-[18px] leading-[1.6]`} />
            </Labelled>
            <Labelled label={t("builder.facts.price")} dark>
              <span className="flex flex-wrap items-center gap-3">
                <span aria-hidden="true" className="jost text-[34px]">৳</span>
                <input inputMode="numeric" value={facts.priceBdt ? num(facts.priceBdt).replace(/,/g, "") : ""} placeholder={t("builder.free")} onChange={(e) => change({ priceBdt: Math.min(LIMITS.price, Number(digitsOf(e.target.value, 8))) }, "price")} className={`${ON_DARK} jost w-44! text-[32px]`} />
                <span className="text-[15px] text-white/75">{t("builder.facts.priceHint")}</span>
              </span>
            </Labelled>
          </div>
          <div>
            <p className="mb-1.5 text-[15px] text-white/75">{t("builder.facts.cover")}</p>
            <ImageField url={facts.thumbnailUrl ?? ""} dropLabel={t("builder.facts.coverDrop")} dark onChange={(url) => change({ thumbnailUrl: url || null })}>
              <CourseCover theme={coverTheme} icon={categoryIcon(facts.category)} image={facts.thumbnailUrl} />
            </ImageField>
          </div>
        </div>
      </div>

      <Card title={t("builder.facts.about")}>
        <textarea rows={6} aria-label={t("builder.facts.about")} placeholder={t("builder.facts.aboutHint")} {...text("description", 20_000)} className={`${FIELD} min-h-36 resize-y leading-[1.7] [field-sizing:content]`} />
      </Card>
      <div className="grid gap-3 tb:grid-cols-2">
        <Card title={t("builder.facts.outcomes")} hint={t("builder.facts.lines")}>
          <textarea rows={5} aria-label={t("builder.facts.outcomes")} placeholder={t("builder.facts.outcomesHint")} {...text("outcomes", 3000)} className={`${FIELD} ${GROW} min-h-32`} />
        </Card>
        <Card title={t("builder.facts.requirements")} hint={t("builder.facts.lines")}>
          <textarea rows={5} aria-label={t("builder.facts.requirements")} placeholder={t("builder.facts.requirementsHint")} {...text("requirements", 2000)} className={`${FIELD} ${GROW} min-h-32`} />
        </Card>
      </div>

      <Card title={t("builder.facts.trainer")}>
        <div className="grid gap-5 tb:grid-cols-[11rem_minmax(0,1fr)]">
          <ImageField url={facts.instructorImage} dropLabel={t("builder.facts.photoDrop")} onChange={(instructorImage) => change({ instructorImage })}>
            <span className="grid aspect-square w-full place-items-center overflow-hidden bg-paper">
              {facts.instructorImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={facts.instructorImage} alt="" className="h-full w-full object-cover" />
              ) : (
                <Icon name="user" className="h-12 w-12 text-slate-400" />
              )}
            </span>
          </ImageField>
          <div className="space-y-4">
            <Labelled label={t("builder.facts.trainerName")}><input {...text("instructorName", 100)} className={FIELD} /></Labelled>
            <Labelled label={t("builder.facts.trainerLine")}><input placeholder={t("builder.facts.trainerLineHint")} {...text("instructorTitle", 150)} className={FIELD} /></Labelled>
            <Labelled label={t("builder.facts.trainerBio")}><textarea rows={3} {...text("instructorBio", 1500)} className={`${FIELD} ${GROW}`} /></Labelled>
          </div>
        </div>
      </Card>

      <Card title={t("builder.facts.place")}>
        <Choices label={t("builder.facts.category")} value={facts.category} options={[["", t("builder.none")], ...CATEGORIES.map((c) => [c, t(`category.${c}`)] as const)]} onChange={(category) => change({ category })} />
        <Choices label={t("builder.facts.level")} value={facts.level} options={LEVELS.map((l) => [l, t(`level.${l}`)] as const)} onChange={(level) => change({ level: level as LevelKey })} />
      </Card>
      <Card title={t("builder.facts.order")}>
        <Switch on={facts.sequential} label={t("builder.facts.sequential")} hint={t(facts.sequential ? "builder.facts.sequentialOn" : "builder.facts.sequentialOff")} onChange={(sequential) => change({ sequential })} />
      </Card>
      <Card title={t("builder.facts.more")}>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/courses/${encodeURIComponent(store.id)}/cards`} className={QUIET}><Icon name="layers" className="h-4 w-4" />{t("builder.facts.cards")}</Link>
          <Link href={`/admin/courses/${encodeURIComponent(store.id)}/live`} className={QUIET}><Icon name="calendar" className="h-4 w-4" />{t("builder.facts.live")}</Link>
        </div>
      </Card>
      <Danger onForget={onForget} />
    </section>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="bg-white p-5 tb:p-6">
      <h2 className="jost text-[23px] normal-case">{title}</h2>
      {hint ? <p className="mt-1 text-[15px] text-slate-600">{hint}</p> : null}
      <div className="mt-4 space-y-5">{children}</div>
    </div>
  );
}

function Labelled({ label, dark = false, children }: { label: string; dark?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className={`mb-1.5 block text-[15px] ${dark ? "text-white/75" : "font-medium"}`}>{label}</span>
      {children}
    </label>
  );
}

function Choices({ label, value, options, onChange }: { label: string; value: string; options: ReadonlyArray<readonly [value: string, label: string]>; onChange: (value: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[15px] font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`min-h-11 cursor-pointer px-4 text-[15px] font-medium ${value === v ? "bg-ink text-white" : "bg-paper text-slate-700 hover:text-brand-600"}`}>{text}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** A picture that can be dropped on, chosen from the computer, or taken from the library. */
function ImageField({ url, dropLabel, dark = false, onChange, children }: { url: string; dropLabel: string; dark?: boolean; onChange: (url: string) => void; children: ReactNode }) {
  const env = useEnv();
  const { t } = env;
  const [hot, setHot] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const link = `min-h-11 cursor-pointer px-3 text-[15px] font-medium ${dark ? "text-white hover:bg-white/10" : "text-brand-600 hover:bg-brand-50"}`;

  const take = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return env.toast({ text: t("builder.picture.type") });
    setPercent(0);
    try {
      const item = await uploadToLibrary(file, { onProgress: (f) => setPercent(Math.round(f * 100)) });
      onChange(item.url);
    } catch (e) {
      env.toast({ text: t(e instanceof Error && e.message === "unsupported" ? "builder.picture.type" : "builder.failed") });
    } finally {
      setPercent(null);
    }
  };

  return (
    <div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setHot(true);
        }}
        onDragLeave={() => setHot(false)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setHot(false);
          void take(e.dataTransfer.files[0]);
        }}
        className={`relative block cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-400 ${hot ? "outline-4 outline-amber-400" : ""}`}
      >
        {children}
        <span className="mt-2 flex min-h-11 items-center justify-center gap-2 bg-white px-3 py-2 text-center text-[15px] font-medium leading-snug text-brand-600 outline outline-slate-300">
          <Icon name="image" className="h-4 w-4" />
          {percent === null ? dropLabel : t("builder.picture.sending", { n: percent })}
        </span>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <div className="mt-1 flex flex-wrap">
        <button type="button" onClick={() => setPicking(true)} className={link}>{t("builder.picture.library")}</button>
        {url ? <button type="button" onClick={() => onChange("")} className={link}>{t("builder.picture.remove")}</button> : null}
      </div>
      {picking ? <PickImage onClose={() => setPicking(false)} onPick={(item) => { setPicking(false); onChange(item.url); }} /> : null}
    </div>
  );
}

function Danger({ onForget }: { onForget: () => void }) {
  const env = useEnv();
  const { store, t } = env;
  const router = useRouter();
  const enrolled = useBuilder((s) => s.course.enrolled);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    const lessons = store.doc.modules.reduce((n, m) => n + m.lessons.length, 0);
    if (!(await env.ask({ title: t("builder.danger.title", { name: store.doc.facts.title }), body: t("builder.danger.body", { n: lessons }), yes: t("builder.danger.yes"), danger: true }))) return;
    setBusy(true);
    const r = await store.alone(() => deleteCourseAction(store.id)).catch(() => null);
    if (r?.ok) {
      onForget();
      return router.push("/admin/courses");
    }
    setBusy(false);
    env.toast({ text: r ? env.error(r.error) : t("builder.failed") });
  };
  return (
    <div className="border-l-4 border-rose-600 bg-white p-5 tb:p-6">
      <h2 className="jost text-[23px] normal-case">{t("builder.danger.heading")}</h2>
      <p className="mt-2 text-[16px] text-slate-700">{enrolled > 0 ? t("builder.danger.enrolled", { n: enrolled }) : t("builder.danger.hint")}</p>
      {enrolled > 0 ? null : <button type="button" disabled={busy} onClick={() => void remove()} className="mt-4 min-h-11 cursor-pointer border border-rose-300 px-4 text-[16px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60">{t("builder.danger.delete")}</button>}
    </div>
  );
}
