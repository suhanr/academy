import Link from "next/link";
import { CopyCourse } from "@/components/admin/CopyCourse";
import { categoryIcon } from "@/components/ui/category";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listAdminCourses } from "@/server/admin/queries";

export default async function AdminCoursesPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const fill = (key: MessageKey, value: number | string) => t(key).replace(/\{\w+\}/, typeof value === "number" ? formatNumber(value, lang) : value);
  const courses = await listAdminCourses();
  const errors = adminErrors(t);

  return (
    <main>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="jost text-[34px] normal-case tb:text-[42px]">{t("builder.list.title")}</h1>
        <Link href="/admin/courses/new" className="btn-gloss"><Icon name="plus" className="h-4 w-4" />{t("builder.list.new")}</Link>
      </div>
      {courses.length === 0 ? (
        <div className="mt-5 bg-white p-6 tb:p-10">
          <h2 className="jost text-[28px] normal-case">{t("builder.list.empty")}</h2>
          <p className="mt-2 text-[16px] text-slate-700">{t("builder.list.emptyHint")}</p>
        </div>
      ) : (
        <ul className="mt-5 space-y-2">
          {courses.map((c) => {
            const live = c.status === "PUBLISHED";
            return (
              <li key={c.id} className="relative grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 bg-white p-3 hover:outline-2 hover:outline-brand-600 tb:grid-cols-[10rem_minmax(0,1fr)_auto] tb:gap-x-6">
                <span className="self-start tb:self-center"><CourseCover theme={c.coverTheme} icon={categoryIcon(c.category)} image={c.thumbnailUrl} /></span>
                <div className="min-w-0">
                  {/* The link covers the whole row; the copy button lies above it. */}
                  <Link href={`/admin/courses/${encodeURIComponent(c.id)}`} className="block break-words text-[18px] font-medium leading-snug before:absolute before:inset-0 before:content-[''] hover:text-brand-700 tb:text-[20px]">{c.title}</Link>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-slate-700">
                    <span className={`flex items-center gap-2 font-medium ${live ? "text-emerald-800" : ""}`}><span aria-hidden="true" className={`h-2 w-2 rounded-full ${live ? "bg-emerald-600" : "bg-slate-400"}`} />{t(live ? "builder.state.live" : "builder.state.draft")}</span>
                    <span>{fill("builder.list.lessons", c.lessonCount)}</span>
                    <span>{fill("builder.list.students", c.enrollmentCount)}</span>
                    <span>{c.priceBdt ? formatBdt(c.priceBdt, lang) : t("builder.free")}</span>
                  </p>
                </div>
                <span className="relative z-10 max-tb:col-start-2">
                  <CopyCourse
                    courseId={c.id}
                    title={fill("builder.list.copyName", c.title)}
                    text={t("builder.list.copy")}
                    label={fill("builder.list.copyLabel", c.title)}
                    busyText={t("builder.list.copying")}
                    errors={errors}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
