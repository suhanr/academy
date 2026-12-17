import Link from "next/link";
import { formatBdt, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listAdminCourses } from "@/server/admin/queries";

export default async function AdminCoursesPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const courses = await listAdminCourses();

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{t("admin.courses.title")}</h1>
        <Link href="/admin/courses/new" className="btn-gloss !min-h-11">
          {t("admin.courses.new")}
        </Link>
      </div>
      {courses.length === 0 ? (
        <p className="text-slate-700">{t("admin.courses.empty")}</p>
      ) : (
        <div className="sheet overflow-x-auto p-2">
          <table className="rtable w-full sm:min-w-[36rem] text-left text-sm">
            <caption className="sr-only">{t("admin.courses.title")}</caption>
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th scope="col" className="p-2">{t("admin.courses.colTitle")}</th>
                <th scope="col" className="p-2">{t("admin.courses.colStatus")}</th>
                <th scope="col" className="p-2">{t("admin.courses.colPrice")}</th>
                <th scope="col" className="p-2">{t("admin.courses.colLessons")}</th>
                <th scope="col" className="p-2">{t("admin.courses.colEnrollments")}</th>
                <th scope="col" className="p-2"><span className="sr-only">{t("admin.courses.manage")}</span></th>
              </tr>
            </thead>
            <tbody>
              {courses.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 transition-colors last:border-0 hover:bg-brand-50/50">
                  <td data-label="" className="p-2 font-medium">{c.title}</td>
                  <td data-label={t("admin.courses.colStatus")} className="p-2">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.status === "PUBLISHED" ? "bg-brand-100 text-brand-800" : "bg-slate-200 text-slate-700"}`}>
                      {c.status === "PUBLISHED" ? t("course.status.published") : t("course.status.draft")}
                    </span>
                  </td>
                  <td data-label={t("admin.courses.colPrice")} className="p-2">{formatBdt(c.priceBdt, lang)}</td>
                  <td data-label={t("admin.courses.colLessons")} className="p-2">{formatNumber(c.lessonCount, lang)}</td>
                  <td data-label={t("admin.courses.colEnrollments")} className="p-2">{formatNumber(c.enrollmentCount, lang)}</td>
                  <td data-label="" className="p-2">
                    <Link href={`/admin/courses/${encodeURIComponent(c.id)}`} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50" aria-label={`${t("admin.courses.manage")}: ${c.title}`}>
                      {t("admin.courses.manage")}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
