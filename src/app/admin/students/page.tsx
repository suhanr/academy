import type { Metadata } from "next";
import Link from "next/link";
import { EnrollForm } from "@/components/portal/EnrollForm";
import { Pager, readList, SearchBox } from "@/components/portal/ListTools";
import { Bar, Empty, PageHead } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatDate, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions, listStudents, PAGE_SIZE } from "@/server/admin/queries";
import { friendlyAgo } from "@/server/portal/when";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.students.title") };
}

export default async function AdminStudentsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const { q, page } = readList(await searchParams);
  const [{ rows, total }, courses] = await Promise.all([listStudents({ q, page }), listCourseOptions()]);
  const n = (v: number) => formatNumber(v, lang);
  const path = "/admin/students";
  const th = "py-3 pr-4 font-normal";

  return (
    <main className="space-y-5">
      <PageHead title={t("admin.students.title")} />
      <details className="bg-white">
        <summary className="flex min-h-14 items-center gap-3 px-5 text-[17px] font-medium tb:px-6">
          <Icon name="plus" className="h-4 w-4 text-brand-600" />
          {t("admin.students.enrollTitle")}
          <Icon name="chevronDown" className="chevron ml-auto h-4 w-4 transition-transform" />
        </summary>
        <div className="max-w-xl space-y-4 px-5 pb-6 pt-1 tb:px-6">
          <p className="text-[16px] leading-relaxed text-slate-700">{t("admin.students.enrollIntro")}</p>
          <EnrollForm courses={courses} />
        </div>
      </details>

      <SearchBox path={path} q={q} label={t("portal2.students.search")} />
      {rows.length === 0 ? (
        <Empty>{t(q ? "portal2.list.noMatch" : "admin.students.empty")}</Empty>
      ) : (
        <div className="sm:bg-white sm:px-6 sm:pb-3">
          <table className="rtable w-full text-left text-[16px]">
            <caption className="sr-only">{t("admin.students.title")}</caption>
            <thead className="text-[15px] text-slate-600">
              <tr className="border-b border-slate-300">
                <th scope="col" className={th}>{t("admin.students.colName")}</th>
                <th scope="col" className={th}>{t("admin.students.colEnrollments")}</th>
                <th scope="col" className={th}>{t("portal2.students.seen")}</th>
                <th scope="col" className="py-3 font-normal">{t("admin.students.colJoined")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-slate-200 align-top">
                  <td data-label="" className="py-4 pr-4 sm:min-w-48">
                    <Link href={`${path}/${encodeURIComponent(s.id)}`} className="text-[17px] font-medium text-brand-700 underline-offset-4 hover:underline">{s.name}</Link>
                    <span className="block wrap-anywhere text-[15px] text-slate-600">{s.email}</span>
                    {s.verified ? null : <span className="block text-[15px] text-amber-800">{t("portal2.students.unverified")}</span>}
                  </td>
                  <td data-label="" className="py-4 pr-4 lg:w-[42%]">
                    {s.courses.length === 0 ? <span className="text-slate-600">{t("portal2.students.noCourse")}</span> : null}
                    <ul className="space-y-3">
                      {s.courses.map((c) => (
                        <li key={c.id}>
                          <p className="flex justify-between gap-4 leading-snug">
                            <span className="min-w-0">{c.title}</span>
                            <span className="whitespace-nowrap text-slate-700">{t("portal2.map.count").replace("{a}", n(c.completed)).replace("{b}", n(c.total))}</span>
                          </p>
                          <Bar percent={c.total > 0 ? (c.completed / c.total) * 100 : 0} label={`${s.name}: ${c.title}`} className="mt-1.5 h-1.5!" />
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td data-label={t("portal2.students.seen")} className="py-4 pr-4 text-slate-700">{s.lastSeenAt ? friendlyAgo(s.lastSeenAt, lang) : t("portal2.students.never")}</td>
                  <td data-label={t("admin.students.colJoined")} className="py-4 text-slate-700">{formatDate(s.createdAt, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager path={path} page={page} total={total} size={PAGE_SIZE} keep={{ q }} />
    </main>
  );
}
