"use client";

import { useState, type FormEvent } from "react";
import { formatDateTime } from "@/lib/format";
import { cancelLiveSessionAction } from "@/server/admin/actions";
import { saveLessonLiveAction } from "@/server/builder/actions";
import type { LiveRow } from "@/server/builder/content";
import { findLesson } from "@/server/builder/model";
import { FIELD, NumberField, QUIET } from "./bits";
import { useEnv } from "./context";

type Form = { title: string; date: string; time: string; minutes: number | null; seats: number | null; url: string };
/** The Bangladesh clock everywhere: that is what the students see. */
const at = (local: string) => new Date(`${local}:00+06:00`);
const today = () => new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);

/** Live classes are booked by students, so nothing here is saved while typing: a button does it. */
export function LiveEditor({ lessonId, sessions }: { lessonId: string; sessions: LiveRow[] }) {
  const env = useEnv();
  const { t, num, lang } = env;
  const [editing, setEditing] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const planned = sessions.filter((s) => s.status === "SCHEDULED");
  return (
    <div className="space-y-3">
      {planned.map((s) =>
        editing === s.id ? (
          <LiveForm key={s.id} lessonId={lessonId} session={s} onDone={() => setEditing(null)} />
        ) : (
          <article key={s.id} className="bg-white p-5">
            <h3 className="text-[19px] font-medium">{s.title}</h3>
            <p className="mt-1 text-[16px]">{formatDateTime(at(s.startsAt), lang)} · {t("builder.live.length", { n: s.durationMin })}</p>
            <p className="mt-1 text-[15px] text-slate-600">{t("builder.live.booked", { n: s.booked, of: num(s.capacity) })}</p>
            {at(s.startsAt).getTime() + s.durationMin * 60_000 < now ? <p className="mt-1 text-[15px] text-slate-600">{t("builder.live.over")}</p> : null}
            <div className="mt-3 flex flex-wrap gap-1">
              <button type="button" onClick={() => setEditing(s.id)} className={QUIET}>{t("builder.live.edit")}</button>
              <Cancel lessonId={lessonId} session={s} />
            </div>
          </article>
        ),
      )}
      {editing === "new" || planned.length === 0 ? (
        <LiveForm key="new" lessonId={lessonId} session={null} onDone={() => setEditing(null)} />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className={QUIET}>{t("builder.live.another")}</button>
      )}
    </div>
  );
}

function Cancel({ lessonId, session }: { lessonId: string; session: LiveRow }) {
  const env = useEnv();
  const { store, t } = env;
  const cancel = async () => {
    if (!(await env.ask({ title: t("builder.live.cancelTitle", { name: session.title }), body: t("builder.live.cancelBody", { n: session.booked }), yes: t("builder.live.cancelYes"), danger: true }))) return;
    const r = await cancelLiveSessionAction(session.id).catch(() => null);
    if (!r?.ok) return env.toast({ text: r ? env.error(r.error) : t("builder.failed") });
    store.setInfo(lessonId, { live: Math.max(0, store.info(lessonId).live - 1) });
    await store.openLesson(lessonId);
  };
  return <button type="button" onClick={() => void cancel()} className="min-h-11 cursor-pointer px-3 text-[15px] font-medium text-rose-700 hover:bg-rose-50">{t("builder.live.cancel")}</button>;
}

function LiveForm({ lessonId, session, onDone }: { lessonId: string; session: LiveRow | null; onDone: () => void }) {
  const env = useEnv();
  const { store, t } = env;
  const key = `${lessonId}/LIVE`;
  const [form, setForm] = useState<Form>(() => {
    if (session) return { title: session.title, date: session.startsAt.slice(0, 10), time: session.startsAt.slice(11), minutes: session.durationMin, seats: session.capacity, url: session.meetingUrl };
    const draft = store.state.drafts[key]?.form as Form | undefined;
    return draft ?? { title: findLesson(store.doc, lessonId)?.lesson.title ?? "", date: "", time: "20:00", minutes: 60, seats: 50, url: "" };
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const change = (patch: Partial<Form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    setError("");
    if (!session) store.edit(lessonId, "LIVE", next, null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setError(t("builder.live.needTitle"));
    if (!form.date || !form.time) return setError(t("builder.live.needTime"));
    if (!/^https:\/\/\S+\.\S+/.test(form.url.trim())) return setError(t("builder.live.needUrl"));
    if (!form.minutes || !form.seats) return setError(t("builder.live.needNumbers"));
    setBusy(true);
    const input = { title: form.title.trim(), startsAt: `${form.date}T${form.time.slice(0, 5)}`, durationMin: form.minutes, capacity: form.seats, meetingUrl: form.url.trim() };
    const r = await store.alone(() => saveLessonLiveAction(store.id, lessonId, session?.id ?? null, input)).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setError(r ? env.error(r.error) : t("builder.failed"));
    if (!session) {
      store.drop(lessonId, "LIVE");
      store.setInfo(lessonId, { live: store.info(lessonId).live + 1 });
    }
    env.toast({ text: t("builder.live.done") });
    await store.openLesson(lessonId);
    onDone();
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-5 bg-white p-5">
      <label className="block">
        <span className="mb-1.5 block text-[15px] font-medium">{t("builder.live.title")}</span>
        <input value={form.title} maxLength={200} onChange={(e) => change({ title: e.target.value })} className={FIELD} />
      </label>
      <div className="flex flex-wrap gap-4">
        <label className="block">
          <span className="mb-1.5 block text-[15px] font-medium">{t("builder.live.date")}</span>
          <input type="date" value={form.date} min={session ? undefined : today()} onChange={(e) => change({ date: e.target.value })} className={`${FIELD} min-h-12 w-auto!`} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[15px] font-medium">{t("builder.live.time")}</span>
          <input type="time" value={form.time} onChange={(e) => change({ time: e.target.value })} className={`${FIELD} min-h-12 w-auto!`} />
        </label>
        <NumberField label={t("builder.live.minutes")} unit={t("builder.minutes.unit")} min={5} max={480} value={form.minutes} onChange={(minutes) => change({ minutes })} />
        <NumberField label={t("builder.live.seats")} unit={t("builder.live.people")} min={1} max={1000} value={form.seats} onChange={(seats) => change({ seats })} />
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[15px] font-medium">{t("builder.live.url")}</span>
        <input type="url" inputMode="url" value={form.url} maxLength={2048} placeholder="https://meet.google.com/..." onChange={(e) => change({ url: e.target.value })} className={FIELD} />
        <span className="mt-1.5 block text-[15px] text-slate-600">{t("builder.live.urlHint")}</span>
      </label>
      {error ? <p role="alert" className="text-[15px] text-rose-700">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="btn-gloss disabled:opacity-60">{t(busy ? "builder.save.saving" : session ? "builder.live.saveChange" : "builder.live.save")}</button>
        {session ? <button type="button" onClick={onDone} className={QUIET}>{t("builder.cancel")}</button> : null}
      </div>
    </form>
  );
}
