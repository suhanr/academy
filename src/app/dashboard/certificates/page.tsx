import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { listEnrollments } from "@/server/enrollment/service";
import { progressByCourse } from "@/server/learning/progress";

export const metadata = { title: "Certificates" };

export default async function CertificatesPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const enrollments = await listEnrollments(user.id);
  const progress = await progressByCourse(user.id, enrollments.map((e) => e.course.id));
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl">{t("portal.certificates.title")}</h1>
        <p className="mt-2 text-slate-600">{t("portal.certificates.intro")}</p>
      </div>
      {enrollments.length === 0 ? <p className="text-slate-700">{t("dashboard.empty")}</p> : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {enrollments.map(({ course }) => {
          const p = progress.get(course.id) ?? { total: 0, completed: 0, percent: 0 };
          const done = p.total > 0 && p.completed >= p.total;
          return (
            <li key={course.id} className={`rounded-md border p-5 ${done ? "border-brand-600 bg-white" : "border-slate-200 bg-white"}`}>
              <div className="flex items-start gap-4">
                <span className={`brackets ${done ? "text-brand-600" : "text-slate-400"}`}>
                  <Icon name="award" className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg leading-snug">{course.title}</h2>
                  {done ? (
                    <Link href={`/certificate/${encodeURIComponent(course.slug)}`} className="btn-gloss mt-4">
                      {t("portal.certificates.open")}
                      <Icon name="arrowRight" className="h-4 w-4" />
                    </Link>
                  ) : (
                    <div className="mt-3">
                      <ProgressBar percent={p.percent} label={course.title} />
                      <p className="mt-1.5 text-sm text-slate-600">
                        {t("portal.certificates.left")} {n(Math.max(0, p.total - p.completed))}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
