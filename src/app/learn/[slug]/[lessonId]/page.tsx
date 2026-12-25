import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, type ReactNode } from "react";
import { LearnActionButton } from "@/components/learn/CompleteButton";
import { LessonFiles, LessonLive, LessonNotes, LessonQuestions, ReportMistake, type Speak } from "@/components/learn/LessonParts";
import { LessonPlayer } from "@/components/learn/LessonPlayer";
import { LessonSteps, type NextStep, type Step } from "@/components/learn/LessonSteps";
import { LessonTabs, type LessonTab } from "@/components/learn/LessonTabs";
import { LessonText } from "@/components/learn/LessonText";
import { PracticePanel } from "@/components/learn/practice/PracticePanel";
import { NextLink } from "@/components/learn/practice/shared";
import { practiceWords } from "@/components/learn/practice/words";
import { ProtectedText } from "@/components/learn/ProtectedText";
import { playerLabels } from "@/components/learn/player/labels";
import { QuizRunner } from "@/components/learn/QuizRunner";
import { StudyTimer } from "@/components/learn/StudyTimer";
import { Icon } from "@/components/ui/Icon";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { completeLessonAction, savePositionAction, startQuizAction, submitPracticeAction, submitQuizAction } from "@/server/learning/actions";
import { learnErrors } from "@/server/learning/error-key";
import { hasStarted } from "@/server/learning/progress";
import { getLessonView, type LessonView } from "@/server/learning/queries";
import type { StudentQuiz } from "@/server/learning/quiz";
import { listLessonNotes } from "@/server/study/notes";
import { listLessonQuestions } from "@/server/study/questions";
import { loadClassroom } from "../load";

export const dynamic = "force-dynamic";

const STEP_LABEL = { VIDEO: "classroom.need.video", QUIZ: "classroom.need.quiz", PRACTICE: "classroom.need.practice" } as const;
const FIRST_MESSAGE = { VIDEO: "classroom.first.video", QUIZ: "classroom.first.quiz", PRACTICE: "classroom.first.practice", FINISH: "classroom.first.finish" } as const;

export default async function LessonPage({ params }: { params: Promise<{ slug: string; lessonId: string }> }) {
  const { slug, lessonId } = await params;
  const { user, course, base } = await loadClassroom(slug);
  // The lesson must belong to this course, and be open for this student.
  const flat = course.modules.flatMap((m) => m.lessons);
  const index = flat.findIndex((l) => l.id === lessonId);
  const here = flat[index];
  if (!here) notFound();

  const lang = await getLang();
  const t = getT(lang);
  const to = (id: string) => `${base}/${encodeURIComponent(id)}`;
  const current = flat.find((l) => l.id === course.currentId);

  if (here.state === "locked") {
    return (
      <main className="bg-[#0a1832] p-6 tb:p-12">
        <p className="flex items-center gap-2 text-[16px] text-sky">
          <Icon name="lock" className="h-4 w-4" />
          {t("classroom.locked.label")}
        </p>
        <h1 className="jost mt-4 break-words text-[34px] font-medium! normal-case! leading-[1.2]! tb:text-[44px]">{here.title}</h1>
        <p className="mt-4 max-w-[36rem] text-[17px] text-white/80">{t("classroom.locked.why")}</p>
        {current ? (
          <div className="mt-8 border-t border-white/15 pt-6">
            <p className="text-[16px] text-white/70">{t("classroom.locked.first")}</p>
            <p className="mt-1 break-words text-[22px] font-medium leading-snug">{current.title}</p>
            <Link href={to(current.id)} className="btn-gloss mt-5 h-[52px]">
              {t("classroom.locked.go")}
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
          </div>
        ) : null}
        {(await hasStarted(user.id, lessonId)) ? <p className="mt-8 text-[16px] text-white/70">{t("classroom.locked.kept")}</p> : null}
      </main>
    );
  }

  const [lesson, notes, questions] = await Promise.all([getLessonView(user.id, lessonId), listLessonNotes(user.id, lessonId), listLessonQuestions(user.id, lessonId)]);
  if (!lesson) notFound();
  const speak: Speak = { t, lang, errors: learnErrors(t) };
  const next = flat[index + 1];
  const prev = flat[index - 1];
  const open = lesson.needs.find((n) => !n.done);

  let step: NextStep | null = null;
  if (next && next.state !== "locked") step = { href: to(next.id), label: t("learn.next") };
  else if (next && course.currentId === lessonId) step = { locked: true, label: t("learn.next"), first: open?.kind ?? "FINISH", message: t(FIRST_MESSAGE[open?.kind ?? "FINISH"]) };
  // Something before this lesson is still open (added later, or left out): that comes first.
  else if (current && current.id !== lessonId) step = { href: to(current.id), label: t("classroom.toOpen") };
  else if (!current) step = { href: base, label: t("classroom.toEnd") };

  const after = {
    message: t(lesson.completed ? "classroom.afterPass" : "classroom.afterPart"),
    next: lesson.completed && step && "href" in step ? step : null,
  };
  const guard = { mark: `${user.name}, ${user.email}`, printNote: t("classroom.noPrint"), className: "p-5 tb:p-8" };

  const parts: Partial<Record<LessonView["blocks"][number], ReactNode>> = {
    TEXT: (
      <ProtectedText {...guard} className="bg-white p-5 text-slate-950 tb:p-10">
        {lesson.intro ? <p className="mb-6 max-w-[44rem] whitespace-pre-line break-words text-[20px] font-medium leading-[1.55] text-slate-950">{lesson.intro}</p> : null}
        <LessonText source={lesson.body} promptLabel={t("classroom.prompt")} />
      </ProtectedText>
    ),
    FILE: <LessonFiles files={lesson.files} {...speak} />,
    LIVE: <LessonLive sessions={lesson.live} {...speak} />,
  };

  const tasks: LessonTab[] = lesson.blocks.flatMap((kind): LessonTab[] => {
    if (kind === "PRACTICE" && lesson.practice) {
      const panel = <PracticePanel key={lessonId} practice={lesson.practice} submit={submitPracticeAction.bind(null, lessonId)} words={practiceWords(t)} after={after} errors={speak.errors} lang={lang} />;
      return [{ id: "practice", label: t("classroom.tab.practice"), panel: <ProtectedText {...guard}>{panel}</ProtectedText> }];
    }
    if (kind === "QUIZ" && lesson.quiz) return [{ id: "quiz", label: t("classroom.tab.quiz"), panel: <ProtectedText {...guard}><Quiz key={lessonId} lessonId={lessonId} quiz={lesson.quiz} after={after} {...speak} /></ProtectedText> }];
    return [];
  });
  const tabs = (
    <LessonTabs
      key={lessonId}
      label={t("classroom.tabs")}
      start={(open?.kind === "QUIZ" || open?.kind === "PRACTICE" ? open.kind.toLowerCase() : tasks[0]?.id) ?? "notes"}
      tabs={[
        ...tasks,
        { id: "notes", label: t("classroom.tab.notes"), panel: <div className="p-5 tb:p-8"><LessonNotes lessonId={lessonId} notes={notes} {...speak} /></div> },
        { id: "ask", label: t("classroom.tab.ask"), panel: <div className="p-5 tb:p-8"><LessonQuestions lessonId={lessonId} questions={questions} {...speak} /></div> },
      ]}
    />
  );
  const isTask = (kind: string) => kind === "QUIZ" || kind === "PRACTICE";
  const tabsAt = lesson.blocks.findIndex(isTask);
  const pending = lesson.video?.status === "UPLOADING" || lesson.video?.status === "PROCESSING";

  return (
    <main>
      <StudyTimer lessonId={lessonId} />
      {lesson.video?.status === "READY" ? (
        <LessonPlayer
          videoId={lesson.video.id}
          lessonId={lessonId}
          title={lesson.title}
          lang={lang}
          durationSec={flat[index]!.durationSec}
          startAt={lesson.completed ? 0 : lesson.positionSec}
          watermark={`${user.name}, ${user.email}`}
          savePosition={savePositionAction.bind(null, lessonId)}
          labels={playerLabels(t)}
        />
      ) : pending ? (
        <p className="grid aspect-video place-items-center border border-dashed border-white/25 p-6 text-center text-[17px] text-white/75">{t("learn.videoPreparing")}</p>
      ) : null}

      <div className={lesson.video?.status === "READY" || pending ? "mt-7" : "mt-3"}>
        <LessonSteps
          key={lessonId}
          title={lesson.title}
          completed={lesson.completed}
          steps={lesson.needs.map((n): Step => ({ kind: n.kind, done: n.done, label: t(STEP_LABEL[n.kind]), ...(n.kind === "VIDEO" ? { leftSec: n.leftSec } : {}) }))}
          next={step}
          lang={lang}
          labels={{ needs: t("classroom.needs"), done: t("classroom.lessonDone"), stepDone: t("classroom.state.done"), minutes: t("classroom.need.minutes"), seconds: t("classroom.need.seconds") }}
        />
      </div>

      <div className="mt-7 space-y-6">
        {/* With a text it stands above that text. */}
        {lesson.intro && !lesson.blocks.includes("TEXT") ? <p className="max-w-[44rem] whitespace-pre-line break-words text-[18px] leading-relaxed text-white/85">{lesson.intro}</p> : null}
        {lesson.blocks.length === 0 && !pending ? <p className="bg-[#0a1832] p-6 text-[17px] text-white/80">{t("classroom.empty")}</p> : null}
        {lesson.blocks.map((kind, i) => (i === tabsAt ? <Fragment key="tabs">{tabs}</Fragment> : isTask(kind) ? null : <Fragment key={kind}>{parts[kind]}</Fragment>))}
        {lesson.needs.length === 0 || (!lesson.completed && !open) ? (
          <section id="finish" aria-live="polite" className="flex flex-col gap-4 bg-[#0a1832] p-5 tb:flex-row tb:items-center tb:justify-between tb:p-6">
            {lesson.completed ? (
              <>
                <p className="flex items-center gap-3 text-[17px]">
                  <Icon name="check" className="h-5 w-5 text-sky" />
                  {after.next ? after.message : t("classroom.lessonDone")}
                </p>
                {after.next ? <NextLink next={after.next} /> : null}
              </>
            ) : (
              <>
                <p className="text-[17px]">{t("classroom.finishAsk")}</p>
                <LearnActionButton action={completeLessonAction.bind(null, lessonId)} label={t("classroom.finish")} pendingLabel={t("learn.working")} errors={speak.errors} />
              </>
            )}
          </section>
        ) : null}
        {tabsAt === -1 ? tabs : null}
        <div className="flex flex-col gap-2 border-t border-white/10 pt-4">
          {prev ? (
            <Link href={to(prev.id)} prefetch={false} className="flex min-h-11 w-fit items-center gap-2 text-[15px] text-white/70 hover:text-white">
              <Icon name="arrowLeft" className="h-4 w-4" />
              {t("learn.prev")}
            </Link>
          ) : null}
          <ReportMistake lessonId={lessonId} {...speak} />
        </div>
      </div>
    </main>
  );
}

function Quiz({ lessonId, quiz, after, t, lang, errors }: { lessonId: string; quiz: StudentQuiz; after: { message: string; next: { href: string; label: string } | null } } & Speak) {
  const n = (v: number) => formatNumber(v, lang);
  return (
    <QuizRunner
      questions={quiz.questions}
      passed={quiz.passed}
      action={submitQuizAction.bind(null, lessonId)}
      timed={quiz.timeLimitMin !== null ? { start: startQuizAction.bind(null, lessonId) } : undefined}
      after={after}
      errors={errors}
      lang={lang}
      labels={{
        timedIntro: t("learn.quiz.timedIntro")
          .replace("{min}", n(quiz.timeLimitMin ?? 0))
          .replace("{neg}", quiz.negativePercent > 0 ? t("learn.quiz.negative").replace("{pct}", n(quiz.negativePercent)) : t("learn.quiz.noNegative")),
        start: t("learn.quiz.start"),
        timeLeft: t("learn.quiz.timeLeft"),
        submitAnyway: t("learn.quiz.submitAnyway"),
        tally: t("learn.quiz.tally"),
        title: t("learn.quiz.title"),
        passMark: `${t("learn.quiz.passMark")}: ${n(quiz.passPercent)}%`,
        submit: t("learn.quiz.submit"),
        pending: t("learn.working"),
        retry: t("learn.quiz.retry"),
        scoreLabel: t("learn.quiz.score"),
        passed: t("learn.quiz.passed"),
        notPassed: t("learn.quiz.notPassed"),
        right: t("learn.quiz.right"),
        wrong: t("learn.quiz.wrong"),
        unanswered: t("learn.quiz.unanswered"),
        alreadyPassed: t("learn.quiz.alreadyPassed"),
      }}
    />
  );
}
