import { CardReviewer } from "@/components/study/CardReviewer";
import { getLang, getT } from "@/lib/i18n";
import { learnErrors } from "@/server/learning/error-key";
import { reviewCardAction } from "@/server/study/actions";
import { deckSummary, dueCards } from "@/server/study/flashcards";
import { loadClassroom } from "../load";

export const dynamic = "force-dynamic";

export default async function CardsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { user, course, base } = await loadClassroom((await params).slug);
  const lang = await getLang();
  const t = getT(lang);
  const [summary, cards] = await Promise.all([deckSummary(user.id, course.id), dueCards(user, course.id)]);

  return (
    <main className="space-y-6">
      <header>
        <h1 className="jost mt-3 text-[34px] font-medium! normal-case! leading-[1.2]! tb:text-[44px]">{t("cards.title")}</h1>
        <p className="mt-3 max-w-[40rem] text-[17px] text-white/75">{t("cards.intro")}</p>
      </header>
      {summary.total === 0 ? (
        <p className="bg-[#0a1832] p-6 text-[17px] text-white/80">{t("cards.empty")}</p>
      ) : (
        <CardReviewer
          cards={cards}
          review={reviewCardAction}
          backHref={base}
          errors={learnErrors(t)}
          lang={lang}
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
