import type { Metadata } from "next";
import Link from "next/link";
import { Bar, Empty, PageHead } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatDate, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { listPendingOrders } from "@/server/enrollment/queries";
import { listEnrollments } from "@/server/enrollment/service";
import { getFeaturedSlug } from "@/server/home/featured";
import { getLearningMap } from "@/server/portal/map";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("portal.classroom.title") };
}

export default async function ClassroomPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [enrollments, pending, featured] = await Promise.all([listEnrollments(user.id), listPendingOrders(user.id), getFeaturedSlug()]);
  const maps = await Promise.all(enrollments.map((e) => getLearningMap(user, e.course.id)));
  const n = (v: number) => formatNumber(v, lang);

  return (
    <main className="space-y-6">
      <PageHead title={t("portal.classroom.title")} />

      {pending.length > 0 ? (
        <section aria-labelledby="pending-title" className="border-l-4 border-amber-500 bg-white p-5 tb:p-6">
          <h2 id="pending-title" className="text-[20px] font-medium">
            {t("dashboard.pendingTitle")}
          </h2>
          <p className="mt-1 text-[16px] leading-relaxed text-slate-700">{t("dashboard.pendingIntro")}</p>
          <ul className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
            {pending.map((o) => (
              <li key={o.orderId} className="flex flex-wrap items-center justify-between gap-x-4 py-3 text-[16px]">
                <Link href={`/courses/${encodeURIComponent(o.courseSlug)}`} className="font-medium underline-offset-4 hover:text-brand-700 hover:underline">
                  {o.courseTitle}
                </Link>
                <span className="text-slate-700">
                  {formatBdt(o.amountBdt, lang)}, {formatDate(o.createdAt, lang)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {enrollments.length === 0 ? (
        <Empty>
          <p>{t("dashboard.empty")}</p>
          <Link href={featured ? `/courses/${featured}` : "/courses"} className="btn-gloss">
            {t("portal.start")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </Empty>
      ) : (
        <ul className="space-y-4">
          {enrollments.map(({ course, enrolledAt }, i) => {
            const map = maps[i];
            const [completed, total] = [map?.completed ?? 0, map?.total ?? 0];
            const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
            const href = `/learn/${encodeURIComponent(course.slug)}`;
            const cover = course.thumbnailUrl?.startsWith("/media/") ? course.thumbnailUrl : null;
            return (
              <li key={course.id} className="flex flex-col gap-5 bg-white p-5 tb:flex-row tb:p-6">
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cover} alt="" loading="lazy" className="aspect-video w-full shrink-0 self-start object-cover tb:w-56" />
                ) : null}
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                  <div>
                    <h2 className="jost text-[26px] leading-[1.25]! tb:text-[30px]">{course.title}</h2>
                    <p className="mt-1 text-[16px] leading-relaxed text-slate-700">
                      {map?.next
                        ? `${t("portal2.job.place").replace("{m}", n(map.next.module)).replace("{l}", n(map.next.lesson))}: ${map.next.title}`
                        : t(map?.finished ? "portal2.job.finished" : "portal2.job.soon")}
                    </p>
                  </div>
                  {total > 0 ? (
                    <div>
                      <Bar percent={percent} label={course.title} />
                      <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-[15px] text-slate-700">
                        <span>
                          {n(completed)} / {n(total)} {t("learn.lessonsDone")} ({n(percent)}%)
                        </span>
                        <span>
                          {t("dashboard.enrolledOn")}: {formatDate(enrolledAt, lang)}
                        </span>
                      </p>
                    </div>
                  ) : null}
                  {total > 0 ? (
                    <div className="flex flex-wrap gap-2.5">
                      {map?.finished ? (
                        <Link href={`/certificate/${encodeURIComponent(course.slug)}`} className="btn-gloss">
                          <Icon name="award" className="h-4 w-4" />
                          {t("portal2.job.certificate")}
                        </Link>
                      ) : null}
                      <Link href={href} className={map?.finished ? "btn-ink" : "btn-gloss"}>
                        {t(map?.finished ? "portal2.classroom.again" : completed > 0 ? "dashboard.continue" : "course.startLearning")}
                        <span className="sr-only">: {course.title}</span>
                        <Icon name="arrowRight" className="h-4 w-4" />
                      </Link>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
