import Link from "next/link";
import { AnswerNotice } from "@/components/learn/AnswerNotice";
import { LessonList, LessonListSheet, type ListProps } from "@/components/learn/LessonList";
import { Icon } from "@/components/ui/Icon";
import { formatDuration, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { deckSummary } from "@/server/study/flashcards";
import { freshAnswer } from "@/server/study/questions";
import { loadClassroom } from "./load";

// Per-user pages: never cached or indexed.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function LearnLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { user, course, base } = await loadClassroom((await params).slug);
  const lang = await getLang();
  const t = getT(lang);
  const [deck, answer] = await Promise.all([deckSummary(user.id, course.id), freshAnswer(user.id, course.id)]);
  const { completed, total, percent } = course.progress;
  const finished = total > 0 && completed === total;

  const list: ListProps = {
    base,
    startModule: course.modules.find((m) => m.lessons.some((l) => l.id === course.currentId))?.id ?? null,
    modules: course.modules.map((m, i) => ({
      id: m.id,
      no: formatNumber(i + 1, lang),
      title: m.title,
      done: m.lessons.length > 0 && m.lessons.every((l) => l.completed),
      lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, state: l.state, length: l.durationSec ? formatDuration(l.durationSec, lang) : "" })),
    })),
    extras: [
      ...(deck.total > 0 ? [{ href: `${base}/cards`, icon: "layers" as const, label: t("cards.nav"), note: `${formatNumber(deck.due, lang)} ${t("cards.due")}` }] : []),
      ...(finished ? [{ href: `/certificate/${encodeURIComponent(course.slug)}`, icon: "award" as const, label: t("learn.certificate") }] : []),
    ],
    labels: { contents: t("learn.contents"), done: t("classroom.state.done"), open: t("classroom.state.open"), locked: t("classroom.state.locked") },
  };

  return (
    <div className="min-h-dvh bg-ink text-white">
      <div className="px-page flex items-center justify-between gap-3 border-t border-white/10 py-3">
        <Link href="/dashboard" className="flex min-h-11 items-center gap-2 text-[15px] text-white/80 hover:text-white">
          <Icon name="arrowLeft" className="h-4 w-4" />
          {t("nav.dashboard")}
        </Link>
        <p className="hidden min-w-0 flex-1 truncate border-l border-white/20 pl-3 text-[15px] text-white/60 tb:block">{course.title}</p>
        <div className="flex shrink-0 items-center gap-3 text-[15px] text-white/80">
          <span>{t("classroom.lessons").replace("{done}", formatNumber(completed, lang)).replace("{total}", formatNumber(total, lang))}</span>
          <span aria-hidden="true" className="hidden h-2 bg-white/15 tb:block tb:w-44">
            <span className="block h-full bg-brand-500 transition-[width] duration-500" style={{ width: `${percent}%` }} />
          </span>
          <LessonListSheet {...list} title={course.title} openLabel={t("classroom.allLessons")} closeLabel={t("classroom.closeList")} />
        </div>
      </div>
      {answer ? (
        <AnswerNotice
          id={answer.id}
          href={`${base}/${encodeURIComponent(answer.lessonId)}#ask`}
          lessonTitle={answer.lessonTitle}
          labels={{ arrived: t("classroom.answerArrived"), see: t("classroom.answerSee"), hide: t("classroom.answerHide") }}
        />
      ) : null}
      <div className="px-page grid grid-cols-1 gap-6 pb-16 dt:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">{children}</div>
        <div className="hidden self-start dt:sticky dt:top-20 dt:block dt:max-h-[calc(100dvh-6rem)] dt:overflow-y-auto">
          <LessonList {...list} />
        </div>
      </div>
    </div>
  );
}
