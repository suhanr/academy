import Link from "next/link";
import { AdminForm } from "@/components/admin/AdminForm";
import { Icon } from "@/components/ui/Icon";
import { getLang, getT } from "@/lib/i18n";
import { createCourseAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { LIMITS } from "@/server/builder/model";

export default async function NewCoursePage() {
  await requireAdminPage();
  const t = getT(await getLang());
  return (
    <main className="max-w-[44rem]">
      <Link href="/admin/courses" className="inline-flex min-h-11 items-center gap-2 text-[15px] font-medium text-brand-600 hover:text-brand-700"><Icon name="arrowLeft" className="h-4 w-4" />{t("builder.all")}</Link>
      <div className="mt-2 bg-white p-5 tb:p-9">
        <h1 className="jost text-[32px] normal-case tb:text-[40px]">{t("builder.new.title")}</h1>
        <p className="mt-3 text-[16px] text-slate-700">{t("builder.new.lead")}</p>
        <div className="mt-6">
          <AdminForm action={createCourseAction} submitLabel={t("builder.new.create")} pendingLabel={t("admin.working")} errors={adminErrors(t)} redirectBase="/admin/courses">
            <input
              name="title"
              required
              maxLength={LIMITS.title}
              autoFocus
              autoComplete="off"
              aria-label={t("builder.course.name")}
              placeholder={t("builder.course.nameHint")}
              className="block w-full border-0 border-b-2 border-slate-300 bg-transparent py-2 text-[22px] font-medium outline-none placeholder:font-normal placeholder:text-slate-400 focus:border-brand-600 tb:text-[26px]"
            />
          </AdminForm>
        </div>
      </div>
    </main>
  );
}
