import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { FORM } from "@/components/portal/list-style";
import { Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { toDhakaLocal } from "@/lib/dhaka-input";
import { fill } from "@/lib/fill";
import { formatClock, formatDay, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { cancelClassAction, deleteClassAction, moveClassAction, postponeClassAction, restoreClassAction, saveAttendanceAction, saveNoteAction } from "@/server/classes/actions";
import { getClassForAdmin } from "@/server/classes/admin";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.page") };
}

export default async function AdminClassPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const found = await getClassForAdmin((await params).id);
  if (!found) notFound();
  const { meeting: m, note, students } = found;
  const errors = adminErrors(t);
  const n = (v: number) => formatNumber(v, lang);
  const slotHref = `/admin/slots/${encodeURIComponent(m.slotId)}`;
  const notify = (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[16px]">
      <input type="checkbox" name="notify" value="1" defaultChecked className="h-5 w-5 min-h-0! accent-brand-600" />
      {t("class.adm.notify")}
    </label>
  );
  const form = { pendingLabel: t("admin.working"), errors, className: `${FORM} pt-2` };
  const fold = (title: string, intro: string, body: React.ReactNode) => (
    <details className="border-t border-slate-200 first:border-t-0">
      <summary className="flex min-h-13 items-center justify-between gap-3 text-[17px] font-medium">
        {title}
        <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
      </summary>
      <div className="pb-5">
        <p className="text-[16px] leading-relaxed text-slate-700">{intro}</p>
        {body}
      </div>
    </details>
  );
  return (
    <main className="space-y-5">
      <Link href={slotHref} className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline">
        <Icon name="arrowLeft" className="h-4 w-4" />
        {m.slotName}
      </Link>
      <section className="flex flex-wrap items-end justify-between gap-6 bg-ink p-6 text-white tb:p-8">
        <div className="min-w-0">
          <p className="label text-sky">{m.number ? fill(t("class.number"), { n: n(m.number) }) : t("class.extra")}</p>
          <h1 className="jost mt-2 break-words text-[30px] leading-[1.25]! tb:text-[38px]">{m.title}</h1>
          <p className="mt-3 text-[17px] text-white/85">
            {formatDay(m.startsAt, lang)}, {formatClock(m.startsAt, lang)}, {fill(t("class.minutes"), { n: n(m.durationMin) })}
            {m.cancelled ? <span className="font-medium text-white">. {t("class.state.cancelled")}</span> : null}
          </p>
        </div>
        {m.cancelled ? (
          <ActionButton action={restoreClassAction.bind(null, m.id)} label={t("class.adm.restore")} pendingLabel={t("admin.working")} errors={errors} />
        ) : m.hasLink ? (
          <a href={`/api/classes/${encodeURIComponent(m.id)}/join`} target="_blank" rel="noreferrer" className="btn-light h-[54px]">
            <Icon name="video" className="h-5 w-5" />
            {t("class.adm.openMeet")}
          </a>
        ) : (
          <Link href={slotHref} className="btn-light h-[54px]">{t("class.adm.linkMissing")}</Link>
        )}
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <Panel title={t("class.note")}>
            <AdminForm action={saveNoteAction.bind(null, m.id)} submitLabel={t("admin.settings.save")} pendingLabel={t("admin.settings.saving")} successMessage={t("admin.settings.saved")} errors={errors} className={FORM}>
              <AdminField id="note" name="note" label={t("class.adm.noteLabel")} hint={t("class.adm.noteHint")} kind="textarea" rows={6} defaultValue={note} maxLength={10000} />
            </AdminForm>
          </Panel>
          {m.cancelled ? null : (
            <Panel title={t("class.adm.change")}>
              {fold(
                t("class.adm.move"),
                t("class.adm.moveIntro"),
                <AdminForm key={m.startsAt.getTime()} action={moveClassAction.bind(null, m.id)} submitLabel={t("class.adm.move")} {...form}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <AdminField id="mv-at" name="startsAt" label={t("class.adm.when")} kind="datetime" defaultValue={toDhakaLocal(m.startsAt)} required />
                    <AdminField id="mv-min" name="durationMin" label={t("class.adm.minutes")} kind="number" defaultValue={m.durationMin} required maxLength={3} />
                  </div>
                  {notify}
                </AdminForm>,
              )}
              {m.extra || m.phase === "over" ? null : fold(t("class.adm.postpone"), t("class.adm.postponeIntro"), <AdminForm action={postponeClassAction.bind(null, m.id)} submitLabel={t("class.adm.postpone")} {...form}>{notify}</AdminForm>)}
              {m.extra ? (
                <div className="border-t border-slate-200 pt-4">
                  <ActionButton action={deleteClassAction.bind(null, m.id)} label={t("class.adm.deleteClass")} pendingLabel={t("admin.deleting")} errors={errors} confirmText={t("admin.confirmDelete")} confirmLabel={t("admin.confirm")} cancelLabel={t("admin.cancel")} redirectTo={slotHref} />
                </div>
              ) : (
                fold(t("class.adm.cancelClass"), t("class.adm.cancelIntro"), <AdminForm action={cancelClassAction.bind(null, m.id)} submitLabel={t("class.adm.cancelClass")} {...form}>{notify}</AdminForm>)
              )}
            </Panel>
          )}
        </div>
        <Panel title={t("class.home.attendance")} aside={<span className="text-[16px] text-slate-700">{fill(t("class.adm.presentN"), { a: n(m.present), b: n(students.length) })}</span>}>
          {students.length === 0 ? (
            <p className="text-[16px] text-slate-700">{t("class.adm.noStudents")}</p>
          ) : (
            <AdminForm key={m.present} action={saveAttendanceAction.bind(null, m.id)} submitLabel={t("class.adm.saveAttendance")} pendingLabel={t("admin.settings.saving")} successMessage={t("admin.settings.saved")} errors={errors} className="space-y-4">
              <p className="text-[16px] leading-relaxed text-slate-700">{t("class.adm.attendanceIntro")}</p>
              <ul className="border-b border-slate-200">
                {students.map((s) => (
                  <li key={s.id} className="border-t border-slate-200">
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[17px]">
                      <input type="checkbox" name="present" value={s.id} defaultChecked={s.present} className="h-5 w-5 accent-brand-600" />
                      {s.name}
                    </label>
                  </li>
                ))}
              </ul>
            </AdminForm>
          )}
        </Panel>
      </div>
    </main>
  );
}
