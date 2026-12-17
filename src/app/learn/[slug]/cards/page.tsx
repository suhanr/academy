import { notFound } from "next/navigation";
import { CardReviewer } from "@/components/study/CardReviewer";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { requireUser } from "@/server/auth/guards";
import { learnErrors } from "@/server/learning/error-key";
import { getLearnCourse } from "@/server/learning/queries";
import { reviewCardAction } from "@/server/study/actions";
import { deckSummary, dueCards } from "@/server/study/flashcards";

export const dynamic = "force-dynamic";

export default async function CardsPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const slug = safeDecodeSlug((await params).slug);
  if (slug === null) notFound();
  const course = await getLearnCourse(user, slug);
  if (!course) notFound();
  const lang = await getLang();
  const t = getT(lang);
  const [summary, cards] = await Promise.all([deckSummary(user.id, course.id), dueCards(user, course.id)]);

  return (
    <main className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("cards.title")}</h1>
        <p className="text-slate-700">{t("cards.intro")}</p>
      </header>
      {summary.total === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-slate-700">{t("cards.empty")}</p>
      ) : (
        <CardReviewer
          cards={cards}
          review={reviewCardAction}
          backHref={`/learn/${encodeURIComponent(course.slug)}`}
          errors={learnErrors(t)}
          labels={{
            remaining: t("cards.remaining"),
            show: t("cards.show"),
            again: t("cards.again"),
            hard: t("cards.hard"),
            good: t("cards.good"),
            easy: t("cards.easy"),
            doneTitle: t("cards.doneTitle"),
            doneBody: t("cards.doneBody"),
            back: t("cards.back"),
          }}
        />
      )}
    </main>
  );
}
