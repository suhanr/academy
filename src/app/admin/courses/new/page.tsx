import Link from "next/link";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { getLang, getT } from "@/lib/i18n";
import { createCourseAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";

export default async function NewCoursePage() {
  await requireAdminPage();
  const t = getT(await getLang());

  return (
    <main className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">{t("admin.courses.createTitle")}</h1>
      <AdminForm
        action={createCourseAction}
        submitLabel={t("admin.courses.createSubmit")}
        pendingLabel={t("admin.working")}
        errors={adminErrors(t)}
        redirectBase="/admin/courses"
      >
        <AdminField id="title" name="title" label={t("admin.field.title")} required maxLength={200} />
        <AdminField id="summary" name="summary" label={t("admin.field.summary")} kind="textarea" required maxLength={500} />
        <AdminField id="description" name="description" label={t("admin.field.description")} kind="textarea" required maxLength={20000} />
        <AdminField
          id="priceBdt"
          name="priceBdt"
          label={t("admin.field.priceBdt")}
          kind="number"
          required
          defaultValue={0}
          hint={t("admin.field.priceHint")}
          maxLength={8}
        />
      </AdminForm>
      <Link href="/admin/courses" className="inline-block text-sm underline">
        {t("common.back")}
      </Link>
    </main>
  );
}
