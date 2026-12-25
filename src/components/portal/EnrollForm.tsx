import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { getLang, getT } from "@/lib/i18n";
import { enrollManuallyAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { FORM } from "./list-style";

/** Opens a course for a student without a payment. With `email` the student is already known. */
export async function EnrollForm({ courses, email }: { courses: { id: string; title: string; status: "DRAFT" | "PUBLISHED" }[]; email?: string }) {
  const t = getT(await getLang());
  return (
    <AdminForm
      action={enrollManuallyAction}
      submitLabel={t("admin.students.enrollSubmit")}
      pendingLabel={t("admin.working")}
      errors={adminErrors(t)}
      successMessage={t("admin.students.enrollDone")}
      resetOnSuccess
      className={FORM}
    >
      {email ? <input type="hidden" name="email" value={email} /> : <AdminField id="enroll-email" name="email" kind="email" label={t("admin.field.email")} required maxLength={254} />}
      <div className="space-y-1">
        <label htmlFor="enroll-course" className="block font-medium">
          {t("admin.field.course")}
        </label>
        <select id="enroll-course" name="courseId" required defaultValue="" className="block h-12 w-full border border-slate-300 bg-white px-3 text-[16px] focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20">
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
  );
}
