import Link from "next/link";
import { CourseCover } from "@/components/ui/CourseCover";
import { Icon } from "@/components/ui/Icon";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { categoryIcon } from "@/components/ui/category";
import { formatBdt, formatDate, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { listPendingOrders } from "@/server/enrollment/queries";
import { listEnrollments } from "@/server/enrollment/service";
import { getFeaturedSlug } from "@/server/home/featured";
import { progressByCourse } from "@/server/learning/progress";

export const metadata = { title: "Classroom" };

export default async function ClassroomPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [enrollments, pending, featured] = await Promise.all([listEnrollments(user.id), listPendingOrders(user.id), getFeaturedSlug()]);
  const progress = await progressByCourse(user.id, enrollments.map((e) => e.course.id));
  const empty = { total: 0, completed: 0, percent: 0 };
  const n = (v: number) => formatNumber(v, lang);

  return (
    <main className="space-y-6">
      <h1 className="text-3xl">{t("portal.classroom.title")}</h1>

      {pending.length > 0 ? (
        <section aria-labelledby="pending-title" className="rounded-md border border-amber-300 bg-amber-50 p-5">
          <h2 id="pending-title" className="text-lg">
            {t("dashboard.pendingTitle")}
          </h2>
          <p className="mt-1 text-sm text-amber-900">{t("dashboard.pendingIntro")}</p>
          <ul className="mt-3 space-y-2">
            {pending.map((o) => (
              <li key={o.orderId} className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-white px-4 py-3 text-sm">
                <Link href={`/courses/${encodeURIComponent(o.courseSlug)}`} className="font-semibold hover:text-brand-700">
                  {o.courseTitle}
                </Link>
                <span className="text-slate-600">
                  {formatBdt(o.amountBdt, lang)} · {formatDate(o.createdAt, lang)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {enrollments.length === 0 ? (
        <div className="rounded-md border border-dashed border-slate-300 bg-white p-10 text-center">
          <Icon name="video" className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-slate-700">{t("dashboard.empty")}</p>
          <Link href={featured ? `/courses/${featured}` : "/courses"} className="btn-gloss mt-5">
            {t("portal.start")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {enrollments.map(({ course, enrolledAt }) => {
            const p = progress.get(course.id) ?? empty;
            return (
              <li key={course.id} className="group relative flex flex-col overflow-hidden rounded-md border border-slate-200 bg-white transition-colors hover:border-brand-600">
                <CourseCover theme={course.coverTheme} icon={categoryIcon(course.category)} image={course.thumbnailUrl} />
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <h2 className="text-lg leading-snug">
                    <Link href={`/learn/${encodeURIComponent(course.slug)}`} className="after:absolute after:inset-0 focus:outline-none">
                      {course.title}
                    </Link>
                  </h2>
                  <div>
                    <ProgressBar percent={p.percent} label={course.title} />
                    <p className="mt-1.5 text-xs text-slate-600">
                      {n(p.completed)} / {n(p.total)} {t("learn.lessonsDone")} ({n(p.percent)}%)
                    </p>
                  </div>
                  <p className="mt-auto flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {t("dashboard.enrolledOn")}: {formatDate(enrolledAt, lang)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                      {p.completed > 0 ? t("dashboard.continue") : t("course.startLearning")}
                      <Icon name="arrowRight" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
