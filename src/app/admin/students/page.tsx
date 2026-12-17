import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { enrollManuallyAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listAdminCourses, listStudents } from "@/server/admin/queries";

export default async function AdminStudentsPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const [students, courses] = await Promise.all([listStudents(), listAdminCourses()]);

  return (
    <main className="space-y-10">
      <h1 className="text-2xl font-bold">{t("admin.students.title")}</h1>

      <section aria-labelledby="enroll-heading" className="max-w-xl space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 id="enroll-heading" className="text-xl font-semibold">
          {t("admin.students.enrollTitle")}
        </h2>
        <p className="text-sm text-slate-700">{t("admin.students.enrollIntro")}</p>
        <AdminForm
          action={enrollManuallyAction}
          submitLabel={t("admin.students.enrollSubmit")}
          pendingLabel={t("admin.working")}
          errors={adminErrors(t)}
          successMessage={t("admin.students.enrollDone")}
          resetOnSuccess
        >
          <AdminField id="enroll-email" name="email" kind="email" label={t("admin.field.email")} required maxLength={254} />
          <div className="space-y-1">
            <label htmlFor="enroll-course" className="block text-sm font-medium">
              {t("admin.field.course")}
            </label>
            <select
              id="enroll-course"
              name="courseId"
              required
              defaultValue=""
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600"
            >
              <option value="" disabled>
                {t("admin.students.enrollSelectCourse")}
              </option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                  {c.status === "DRAFT" ? ` (${t("course.status.draft")})` : ""}
                </option>
              ))}
            </select>
          </div>
        </AdminForm>
      </section>

      {students.length === 0 ? (
        <p className="text-slate-700">{t("admin.students.empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="rtable w-full sm:min-w-[36rem] text-left text-sm">
            <caption className="sr-only">{t("admin.students.title")}</caption>
            <thead className="border-b border-slate-300">
              <tr>
                <th scope="col" className="p-2">{t("admin.students.colName")}</th>
                <th scope="col" className="p-2">{t("admin.students.colEmail")}</th>
                <th scope="col" className="p-2">{t("admin.students.colVerified")}</th>
                <th scope="col" className="p-2">{t("admin.students.colJoined")}</th>
                <th scope="col" className="p-2">{t("admin.students.colEnrollments")}</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="border-b border-slate-200">
                  <td data-label={t("admin.students.colName")} className="p-2 font-medium">{s.name}</td>
                  <td data-label={t("admin.students.colEmail")} className="p-2 break-all">{s.email}</td>
                  <td data-label={t("admin.students.colVerified")} className="p-2">{s.verified ? t("admin.yes") : t("admin.no")}</td>
                  <td data-label={t("admin.students.colJoined")} className="p-2 whitespace-nowrap">{formatDateTime(s.createdAt, lang)}</td>
                  <td data-label={t("admin.students.colEnrollments")} className="p-2">{formatNumber(s.enrollmentCount, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
