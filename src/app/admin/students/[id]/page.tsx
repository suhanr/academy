import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EnrollForm } from "@/components/portal/EnrollForm";
import { OrdersTable } from "@/components/portal/OrdersTable";
import { Bar, PageHead, Panel } from "@/components/portal/Shell";
import { TemporaryPassword } from "@/components/portal/TemporaryPassword";
import { Icon } from "@/components/ui/Icon";
import { formatDate, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { setStudentPasswordAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getStudentForAdmin, listCourseOptions } from "@/server/admin/queries";
import { friendlyAgo } from "@/server/portal/when";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.students.title") };
}

export default async function AdminStudentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const [student, courses] = await Promise.all([getStudentForAdmin((await params).id), listCourseOptions()]);
  if (!student) notFound();
  const n = (v: number) => formatNumber(v, lang);
  const others = courses.filter((c) => !student.courses.some((mine) => mine.id === c.id));
  const facts = [
    [t("admin.students.colEmail"), student.email],
    [t("portal2.students.seen"), student.lastSeenAt ? friendlyAgo(student.lastSeenAt, lang) : t("portal2.students.never")],
    [t("admin.students.colJoined"), formatDate(student.createdAt, lang)],
  ];

  return (
    <main className="space-y-5">
      <Link href="/admin/students" className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline">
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
        {student.verified ? null : <p className="mt-4 text-[16px] text-amber-800">{t("portal2.students.unverified")}</p>}
      </Panel>
      <div className="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
        <Panel title={t("portal2.students.courses")}>
          {student.courses.length === 0 ? <p className="text-[16px] text-slate-700">{t("portal2.students.noCourse")}</p> : null}
          <ul className="space-y-5">
            {student.courses.map((c) => (
              <li key={c.id} className="text-[17px]">
                <p className="flex justify-between gap-4 leading-snug">
                  <span className="min-w-0">{c.title}</span>
                  <span className="whitespace-nowrap text-[16px] text-slate-700">{t("portal2.map.count").replace("{a}", n(c.completed)).replace("{b}", n(c.total))}</span>
                </p>
                <Bar percent={c.total > 0 ? (c.completed / c.total) * 100 : 0} label={c.title} className="mt-2" />
              </li>
            ))}
          </ul>
        </Panel>
        <div className="space-y-5">
          {others.length > 0 ? (
            <Panel title={t("admin.students.enrollTitle")}>
              <EnrollForm courses={others} email={student.email} />
            </Panel>
          ) : null}
          {student.isStudent ? (
            <Panel title={t("portal2.password.title")}>
              <TemporaryPassword
                action={setStudentPasswordAction.bind(null, student.id)}
                errors={adminErrors(t)}
                labels={{
                  intro: t("portal2.password.intro"),
                  ask: t("portal2.password.ask"),
                  sure: t("portal2.password.sure"),
                  yes: t("portal2.password.yes"),
                  no: t("admin.cancel"),
                  working: t("admin.working"),
                  ready: t("portal2.password.ready"),
                  tell: t("portal2.password.tell"),
                  copy: t("portal2.password.copy"),
                  copied: t("portal2.password.copied"),
                }}
              />
            </Panel>
          ) : null}
        </div>
      </div>
      {student.orders.length > 0 ? (
        <Panel title={t("admin.orders.title")}>
          <OrdersTable orders={student.orders} showStudent={false} />
        </Panel>
      ) : null}
    </main>
  );
}
