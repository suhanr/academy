import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { MeetingRow } from "@/components/classes/MeetingRow";
import { SlotFields } from "@/components/classes/SlotFields";
import { FORM } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { describeWeekly } from "@/lib/schedule";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { addClassAction, deleteSlotAction, updateSlotAction } from "@/server/classes/actions";
import { getSlotForAdmin } from "@/server/classes/admin";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.adm.slots") };
}

export default async function SlotPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const found = await getSlotForAdmin((await params).id);
  if (!found) notFound();
  const { slot, meetings, students, unused } = found;
  const errors = adminErrors(t);
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-5">
      <Link href="/admin/slots" className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline">
        <Icon name="arrowLeft" className="h-4 w-4" />
        {t("class.adm.slots")}
      </Link>
      <PageHead title={slot.name} intro={describeWeekly(slot.weekly, lang)} />
      <div className="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-5">
          <Panel title={t("class.adm.classes")}>
            <p className="mb-4 text-[16px] leading-relaxed text-slate-700">{t("class.adm.classesIntro")}</p>
            {meetings.length === 0 ? <p className="text-[16px] text-slate-700">{t("class.adm.noClasses")}</p> : null}
            <ul className={meetings.length > 0 ? "border-b border-slate-200" : ""}>
              {meetings.map((m) => (
                <MeetingRow key={m.id} meeting={m} lang={lang} t={t} href={`/admin/classes/${encodeURIComponent(m.id)}`} state={m.cancelled ? t("class.state.cancelled") : m.phase === "over" ? fill(t("class.adm.presentN"), { a: n(m.present), b: n(students.length) }) : ""} />
              ))}
            </ul>
            <details className="mt-4">
              <summary className="flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700">
                <Icon name="plus" className="h-4 w-4" />
                {t("class.adm.extra")}
              </summary>
              <AdminForm action={addClassAction.bind(null, slot.id)} submitLabel={t("class.adm.extraAdd")} pendingLabel={t("admin.working")} errors={errors} resetOnSuccess className={`${FORM} max-w-xl pt-2`}>
                <p className="text-[16px] leading-relaxed text-slate-700">{t("class.adm.extraIntro")}</p>
                <AdminField id="x-title" name="title" label={t("class.adm.topicName")} required maxLength={200} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <AdminField id="x-at" name="startsAt" label={t("class.adm.when")} kind="datetime" required />
                  <AdminField id="x-min" name="durationMin" label={t("class.adm.minutes")} kind="number" defaultValue={slot.durationMin} required maxLength={3} />
                </div>
              </AdminForm>
            </details>
          </Panel>
          <Panel title={fill(t("class.adm.studentsN"), { n: n(students.length) })}>
            {students.length === 0 ? <p className="text-[16px] text-slate-700">{t("class.adm.noStudents")}</p> : null}
            <ul className="divide-y divide-slate-200">
              {students.map((s) => (
                <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3 text-[16px]">
                  <Link href={`/admin/learners/${encodeURIComponent(s.id)}`} className="text-[17px] font-medium text-brand-700 underline-offset-4 hover:underline">{s.name}</Link>
                  {s.phone ? <a href={`tel:${s.phone}`} className="text-slate-700 hover:underline">{s.phone}</a> : null}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title={t("class.adm.editSlot")}>
            <AdminForm action={updateSlotAction.bind(null, slot.id)} submitLabel={t("admin.settings.save")} pendingLabel={t("admin.settings.saving")} successMessage={t("admin.settings.saved")} errors={errors} className={FORM}>
              <SlotFields slot={slot} lang={lang} t={t} />
              <p className="border-l-4 border-amber-600 bg-amber-50 p-3 text-[15px] leading-relaxed">{t("class.adm.retimeNote")}</p>
            </AdminForm>
          </Panel>
          {unused ? (
            <Panel>
              <ActionButton action={deleteSlotAction.bind(null, slot.id)} label={t("class.adm.deleteSlot")} pendingLabel={t("admin.deleting")} errors={errors} confirmText={t("admin.confirmDelete")} confirmLabel={t("admin.confirm")} cancelLabel={t("admin.cancel")} redirectTo="/admin/slots" />
            </Panel>
          ) : null}
        </div>
      </div>
    </main>
  );
}
