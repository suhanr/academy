import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { FORM } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { TemporaryPassword } from "@/components/portal/TemporaryPassword";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatBdt, formatDate, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { describeWeekly } from "@/lib/schedule";
import { setStudentPasswordAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getStudentForAdmin } from "@/server/admin/queries";
import { moveLearnerAction, removeLearnerAction } from "@/server/classes/actions";
import { getLearnerSeat } from "@/server/classes/admin";
import { listSlots } from "@/server/classes/slots";
import { getPortal } from "@/server/classes/student";
import { friendlyAgo } from "@/server/portal/when";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.students.title") };
}

export default async function LearnerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const { id } = await params;
  const [student, seat] = await Promise.all([getStudentForAdmin(id), getLearnerSeat(id)]);
  if (!student || !seat) notFound();
  const [slots, portal] = await Promise.all([listSlots(seat.courseId), getPortal(id)]);
  const others = slots.filter((s) => s.id !== seat.batchId && s.seatsLeft > 0);
  const errors = adminErrors(t);
  const n = (v: number) => formatNumber(v, lang);
  const facts = [
    [t("class.adm.phone"), seat.user.phone ?? ""],
    [t("admin.students.colEmail"), student.email],
    [t("class.adm.occupation"), seat.user.occupation],
    [t("class.adm.district"), seat.user.district],
    [t("class.adm.joined"), formatDate(seat.createdAt, lang)],
    [t("portal2.students.seen"), student.lastSeenAt ? friendlyAgo(student.lastSeenAt, lang) : t("portal2.students.never")],
  ].filter(([, value]) => value);
  return (
    <main className="space-y-5">
      <Link href="/admin/learners" className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline">
        <Icon name="arrowLeft" className="h-4 w-4" />
        {t("portal2.students.back")}
      </Link>
      <PageHead title={student.name} />
      <Panel>
        <dl className="grid gap-x-8 gap-y-4 text-[16px] tb:grid-cols-3">
          {facts.map(([name, value]) => (
            <div key={name} className="min-w-0">
              <dt className="text-[15px] text-slate-600">{name}</dt>
              <dd className="mt-0.5 break-words text-[17px]">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title={t("class.adm.slot")}>
          <p className="text-[18px] font-medium">{seat.batch!.name}</p>
          <p className="text-[16px] text-slate-700">{describeWeekly(seat.batch!.weekly, lang)}</p>
          <p className="mt-3 text-[16px]">{fill(t("class.adm.attended"), { a: n(portal.attendance.present), b: n(portal.attendance.held) })}</p>
          {others.length > 0 ? (
            <AdminForm action={moveLearnerAction.bind(null, id)} submitLabel={t("class.adm.moveLearner")} pendingLabel={t("admin.working")} successMessage={t("class.adm.moved")} errors={errors} className={`${FORM} mt-5 border-t border-slate-200 pt-5`}>
              <AdminField id="move-slot" name="slotId" label={t("class.adm.otherSlot")} kind="select" options={others.map((s) => ({ value: s.id, label: `${s.name}: ${describeWeekly(s.weekly, lang)}` }))} defaultValue={others[0].id} />
            </AdminForm>
          ) : null}
          <div className="mt-5 border-t border-slate-200 pt-5">
            <ActionButton action={removeLearnerAction.bind(null, id, seat.courseId)} label={t("class.adm.remove")} pendingLabel={t("admin.working")} errors={errors} confirmText={fill(t("class.adm.removeSure"), { name: student.name })} confirmLabel={t("class.adm.removeYes")} cancelLabel={t("admin.cancel")} redirectTo="/admin/learners" />
          </div>
        </Panel>
        <div className="space-y-5">
          <Panel title={t("class.adm.payments")}>
            <ul className="divide-y divide-slate-200">
              {student.orders.map((o) => (
                <li key={o.id} className="flex justify-between gap-4 py-3 text-[16px] first:pt-0 last:pb-0">
                  <span>{formatDate(o.createdAt, lang)}</span>
                  <span className="font-medium">{formatBdt(o.amountBdt, lang)}, {t(`portal.payments.${o.status}`)}</span>
                </li>
              ))}
            </ul>
          </Panel>
          {student.isStudent ? (
            <Panel title={t("portal2.password.title")}>
              <TemporaryPassword
                action={setStudentPasswordAction.bind(null, student.id)}
                errors={errors}
                labels={{
                  intro: t("portal2.password.intro"), ask: t("portal2.password.ask"), sure: t("portal2.password.sure"), yes: t("portal2.password.yes"), no: t("admin.cancel"),
                  working: t("admin.working"), ready: t("portal2.password.ready"), tell: t("portal2.password.tell"), copy: t("portal2.password.copy"), copied: t("portal2.password.copied"),
                }}
              />
            </Panel>
          ) : null}
        </div>
      </div>
    </main>
  );
}
