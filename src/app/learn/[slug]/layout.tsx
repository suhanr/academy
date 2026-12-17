import { notFound } from "next/navigation";
import { LearnSidebar } from "@/components/learn/LearnSidebar";
import { formatDuration, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { requireUser } from "@/server/auth/guards";
import { getLearnCourse } from "@/server/learning/queries";
import { deckSummary } from "@/server/study/flashcards";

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
  const deck = await deckSummary(user.id, course.id);

  const modules = course.modules.map((m) => ({
    id: m.id,
    title: m.title,
    lessons: m.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      completed: l.completed,
      meta: [l.durationSec ? formatDuration(l.durationSec, lang) : "", l.hasQuiz ? t("learn.hasQuiz") : ""].filter(Boolean).join(" · "),
    })),
  }));

  return (
    <div className="mx-auto grid max-w-[76rem] gap-6 px-3.5 py-6 sm:px-8 lg:grid-cols-[340px_1fr]">
      <LearnSidebar
        base={base}
        courseTitle={course.title}
        percent={course.progress.percent}
        progressText={`${formatNumber(course.progress.completed, lang)} / ${formatNumber(course.progress.total, lang)} ${t("learn.lessonsDone")} (${formatNumber(course.progress.percent, lang)}%)`}
        modules={modules}
        labels={{ contents: t("learn.contents"), completed: t("learn.completed"), certificate: t("learn.certificate") }}
        certificateHref={course.progress.total > 0 && course.progress.percent === 100 ? `/certificate/${encodeURIComponent(course.slug)}` : null}
        cardsLink={deck.total > 0 ? { href: `${base}/cards`, label: t("cards.nav"), due: `${formatNumber(deck.due, lang)} ${t("cards.due")}` } : null}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
