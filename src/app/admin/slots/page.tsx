import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/AdminForm";
import { SlotFields } from "@/components/classes/SlotFields";
import { slotStart } from "@/components/classes/SlotPicker";
import { FORM } from "@/components/portal/list-style";
import { Bar, Empty, PageHead } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { describeWeekly } from "@/lib/schedule";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { createSlotAction } from "@/server/classes/actions";
import { getLiveCourse } from "@/server/classes/course";
import { listSlots } from "@/server/classes/slots";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.adm.slots") };
}

export default async function SlotsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const course = await getLiveCourse();
  if (!course) {
    return (
      <main className="space-y-5">
        <PageHead title={t("class.adm.slots")} />
        <Empty>
          <p>{t("class.adm.courseFirst")}</p>
          <Link href="/admin/syllabus" className="btn-gloss">{t("class.adm.course")}</Link>
        </Empty>
      </main>
    );
  }
  const slots = await listSlots(course.id);
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-5">
      <PageHead title={t("class.adm.slots")} intro={t("class.adm.slotsIntro")} />
      <ul className="space-y-4">
        {slots.map((s) => (
          <li key={s.id}>
            <Link href={`/admin/slots/${encodeURIComponent(s.id)}`} className="grid gap-x-8 gap-y-3 bg-white p-5 transition-colors hover:bg-brand-50 tb:grid-cols-[3fr_2fr_auto] tb:items-center tb:p-6">
              <span className="min-w-0">
                <span className="block text-[20px] font-medium leading-snug">{s.name}</span>
                <span className="mt-1 block text-[16px] text-slate-700">{describeWeekly(s.weekly, lang)}</span>
                <span className="block text-[16px] text-slate-700">{slotStart(s, lang, t)}</span>
                {s.meetingUrl ? null : <span className="mt-1 block text-[16px] font-medium text-amber-800">{t("class.adm.linkMissing")}</span>}
                {s.open ? null : <span className="mt-1 block text-[16px] font-medium text-slate-600">{t("class.adm.closed")}</span>}
              </span>
              <span>
                <span className="text-[16px]">{fill(t("class.adm.seatsUsed"), { a: n(s.taken), b: n(s.seats) })}</span>
                <Bar percent={(s.taken / s.seats) * 100} label={s.name} className="mt-2" />
              </span>
              <Icon name="arrowRight" className="h-5 w-5 max-tb:hidden" />
            </Link>
          </li>
        ))}
      </ul>
      <details className="bg-white" open={slots.length === 0}>
        <summary className="flex min-h-14 items-center gap-3 px-5 text-[17px] font-medium tb:px-6">
          <Icon name="plus" className="h-4 w-4 text-brand-600" />
          {t("class.adm.newSlot")}
          <Icon name="chevronDown" className="chevron ml-auto h-4 w-4 transition-transform" />
        </summary>
        <div className="max-w-2xl px-5 pb-6 pt-2 tb:px-6">
          <AdminForm action={createSlotAction.bind(null, course.id)} submitLabel={t("class.adm.createSlot")} pendingLabel={t("admin.working")} errors={adminErrors(t)} redirectBase="/admin/slots" className={FORM}>
            <SlotFields lang={lang} t={t} />
          </AdminForm>
        </div>
      </details>
    </main>
  );
}
