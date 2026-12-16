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
        <h1 className="text-2xl font-bold">{t("admin.courses.title")}</h1>
        <Link href="/admin/courses/new" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700">
          {t("admin.courses.new")}
        </Link>
      </div>
      {courses.length === 0 ? (
        <p className="text-slate-700">{t("admin.courses.empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="sr-only">{t("admin.courses.title")}</caption>
            <thead className="border-b border-slate-300">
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
                <tr key={c.id} className="border-b border-slate-200">
                  <td className="p-2 font-medium">{c.title}</td>
                  <td className="p-2">
                    {c.status === "PUBLISHED" ? t("course.status.published") : t("course.status.draft")}
                  </td>
                  <td className="p-2">{formatBdt(c.priceBdt, lang)}</td>
                  <td className="p-2">{formatNumber(c.lessonCount, lang)}</td>
                  <td className="p-2">{formatNumber(c.enrollmentCount, lang)}</td>
                  <td className="p-2">
                    <Link href={`/admin/courses/${encodeURIComponent(c.id)}`} className="underline" aria-label={`${t("admin.courses.manage")}: ${c.title}`}>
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
