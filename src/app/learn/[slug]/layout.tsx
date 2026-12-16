import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDuration, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { requireUser } from "@/server/auth/guards";
import { getLearnCourse } from "@/server/learning/queries";

// Per-user pages: never cached or indexed.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function LearnLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const user = await requireUser();
  const slug = safeDecodeSlug((await params).slug);
  if (slug === null) notFound();
  const course = await getLearnCourse(user, slug);
  if (!course) notFound();

  const lang = await getLang();
  const t = getT(lang);
  const base = `/learn/${encodeURIComponent(course.slug)}`;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[320px_1fr]">
      <aside aria-label={t("learn.contents")} className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <Link href={base} className="font-semibold hover:text-indigo-700">
            {course.title}
          </Link>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={course.progress.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-emerald-500" style={{ width: `${course.progress.percent}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {formatNumber(course.progress.completed, lang)} / {formatNumber(course.progress.total, lang)} {t("learn.lessonsDone")} ({formatNumber(course.progress.percent, lang)}%)
          </p>
        </div>
        <nav className="space-y-3">
          {course.modules.map((m) => (
            <div key={m.id} className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <h2 className="border-b border-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">{m.title}</h2>
              <ul>
                {m.lessons.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`${base}/${encodeURIComponent(l.id)}`}
                      className="flex items-start gap-2 px-4 py-2.5 text-sm hover:bg-indigo-50"
                    >
                      <span
                        aria-label={l.completed ? t("learn.completed") : undefined}
                        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${l.completed ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300"}`}
                      >
                        {l.completed ? "✓" : ""}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block">{l.title}</span>
                        <span className="text-xs text-slate-500">
                          {l.durationSec ? formatDuration(l.durationSec, lang) : ""}
                          {l.hasQuiz ? `${l.durationSec ? " · " : ""}${t("learn.hasQuiz")}` : ""}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
