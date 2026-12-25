import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ActButton } from "@/components/portal/Act";
import { LearningMap, type MapLabels } from "@/components/portal/LearningMap";
import { Panel } from "@/components/portal/Shell";
import { WeekStrip } from "@/components/portal/WeekStrip";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatDate, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { listPendingOrders } from "@/server/enrollment/queries";
import { getFeaturedSlug } from "@/server/home/featured";
import { bookLiveSessionAction, cancelBookingAction } from "@/server/learning/actions";
import { learnErrors } from "@/server/learning/error-key";
import { listLiveSessionsForStudent } from "@/server/learning/live";
import { listAnswers, listFeedback, nextOpenAssignment } from "@/server/portal/inbox";
import { getLearningMap, getPreviewMap, listMyCourses } from "@/server/portal/map";
import { listNoticesForStudent } from "@/server/portal/notices";
import { lastSevenDays, learningStreak } from "@/server/portal/time";
import { friendlyTime } from "@/server/portal/when";
import { getContact } from "@/server/settings/contact";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("portal.nav.dashboard") };
}

const cardButton = "mt-auto flex min-h-12 w-full max-w-md items-center justify-center px-4 py-2 text-center text-[16px] font-medium leading-snug transition-colors";
const dark = `${cardButton} bg-ink text-white hover:bg-slate-800`;

/** The one big job of the page: a line above, a large name, a line under it and the button. */
function Job({ over, title, under, percent = 0, children }: { over: string; title: string; under?: ReactNode; percent?: number; children: ReactNode }) {
  return (
    <section className="bg-brand-600 p-6 text-white tb:p-8" aria-labelledby="next-title">
      <div className="flex flex-col gap-7 tb:flex-row tb:items-end tb:justify-between">
        <div className="min-w-0">
          <p className="text-[16px] text-white/90">{over}</p>
          <h1 id="next-title" className="jost mt-2 break-words text-[36px] font-medium! leading-[1.18]! tb:text-[52px]">{title}</h1>
          {under ? <div className="mt-2 max-w-xl text-[17px] leading-relaxed text-white/90">{under}</div> : null}
        </div>
        <div className="flex shrink-0 flex-col gap-2.5 min-[420px]:flex-row tb:flex-col dt:flex-row">{children}</div>
      </div>
      {percent > 0 ? (
        <div className="mt-7 h-2 bg-ink/30" aria-hidden="true">
          <div className="h-full bg-white" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
    </section>
  );
}
const jobButton = "min-h-14! px-7! text-[17px]";

/** How much to send and how, always together. */
function Pay({ amount, how, className }: { amount: string; how: string; className: string }) {
  return (
    <span className={`my-3 block border-l-2 pl-4 ${className}`}>
      <span className="block font-medium">{amount}</span>
      {how ? <span className="block whitespace-pre-line break-words">{how}</span> : null}
    </span>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const n = (v: number) => formatNumber(v, lang);
  const wanted = (await searchParams).course;
  const [courses, pending] = await Promise.all([listMyCourses(user.id), listPendingOrders(user.id)]);
  const course = courses.find((c) => c.slug === wanted) ?? courses[0];
  const previewSlug = course ? null : (pending[0]?.courseSlug ?? (await getFeaturedSlug()));
  const [map, week, streak, sessions, feedback, open, answers, notices, contact] = await Promise.all([
    course ? getLearningMap(user, course.id) : previewSlug ? getPreviewMap(previewSlug) : null,
    lastSevenDays(user.id),
    learningStreak(user.id),
    listLiveSessionsForStudent(user.id),
    listFeedback(user.id),
    nextOpenAssignment(user.id),
    listAnswers(user.id),
    listNoticesForStudent(user.id, 4),
    getContact(),
  ]);
  const next = map?.next ?? null;
  const slug = map ? encodeURIComponent(map.slug) : "";
  const place = next ? t("portal2.job.place").replace("{m}", n(next.module)).replace("{l}", n(next.lesson)) : "";
  const minutes = next?.minutes ? t("portal2.job.minutes").replace("{n}", n(next.minutes)) : "";
  const labels: MapLabels = {
    title: t(course ? "portal2.map" : "portal2.map.preview"),
    count: t(course ? "portal2.map.count" : "portal2.map.lessons"),
    module: t("portal2.map.module"),
    minutes: t("portal2.map.minutes"),
    done: t("portal2.state.done"),
    now: t(course ? "portal2.state.now" : "portal2.state.free"),
    open: t(course ? "portal2.state.open" : "portal2.state.free"),
    locked: t("portal2.state.locked"),
    empty: t("portal2.map.empty"),
    wait: t(course ? "portal2.map.wait" : "portal2.map.join"),
    waitLink: t(course ? "portal2.map.waitLink" : "portal2.map.joinLink"),
  };

  const toSend = (amountBdt: number) => `${t("public.contact.amount")}: ${formatBdt(amountBdt, lang)}`;
  const job = (): ReactNode => {
    if (map && course) {
      const learn = `/learn/${slug}`;
      if (map.finished) {
        return (
          <Job over={t("portal2.job.finished")} title={map.title} under={t("portal2.job.finishedSub")}>
            <Link href={`/certificate/${slug}`} className={`btn-light ${jobButton}`}>
              <Icon name="award" className="h-4 w-4" />
              {t("portal2.job.certificate")}
            </Link>
          </Job>
        );
      }
      // An enrolled student may be ahead of the trainer: the course is there, its lessons are not.
      if (!next) return <Job over={t("portal2.job.soon")} title={map.title} under={t("portal2.job.soonSub")}>{null}</Job>;
      const under = next.videoDone ? t("portal2.job.videoDone") : next.minutesLeft ? t("portal2.job.left").replace("{n}", n(next.minutesLeft)) : minutes;
      return (
        <Job over={courses.length > 1 ? `${map.title}: ${place}` : place} title={next.title} under={under} percent={next.percent}>
          <Link href={`${learn}/${encodeURIComponent(next.id)}`} className={`btn-light ${jobButton}`}>
            <Icon name="play" className="h-4 w-4" />
            {map.completed === 0 && next.percent === 0 ? t("portal2.job.start") : t("portal.continue")}
          </Link>
        </Job>
      );
    }
    const order = pending[0];
    const pay = order ? <><span className="block">{t("portal2.job.pendingSub")}</span><Pay amount={toSend(order.amountBdt)} how={contact.payment} className="border-white/60" /></> : null;
    const over = order ? t("portal2.job.pending") : t("portal2.job.hello").replace("{name}", user.name);
    if (!map) return <Job over={over} title={order ? order.courseTitle : t("portal2.job.noCourse")} under={pay ?? t("portal2.job.noCourseSub")}>{null}</Job>;
    return (
      <Job
        over={over}
        title={order ? order.courseTitle : t(next ? "portal2.job.free" : "portal2.job.pick")}
        under={
          <>
            {pay ?? <span className="block">{map.title}</span>}
            {next ? (
              <span className="block">
                {t("portal2.job.freeLesson")} {next.title}
                {next.minutes ? ` (${labels.minutes.replace("{n}", n(next.minutes))})` : ""}
              </span>
            ) : null}
          </>
        }
      >
        {next ? (
          <Link href={`/preview/${slug}/${encodeURIComponent(next.id)}`} className={`btn-light ${jobButton}`}>
            <Icon name="play" className="h-4 w-4" />
            {t("portal2.job.watchFree")}
          </Link>
        ) : null}
        <Link href={`/courses/${slug}`} className={`${next ? "btn-ghost" : "btn-light"} ${jobButton}`}>
          {t("portal2.job.seeCourse")}
        </Link>
      </Job>
    );
  };

  // A cancelled class still matters to someone who had a seat in it.
  const live = sessions.find((s) => !s.cancelled || s.booked);
  const errors = learnErrors(t);
  const act = { pendingLabel: t("learn.working"), errors };
  const mark = feedback[0];

  const cards: ReactNode[] = [];
  if (live) {
    cards.push(
      <Panel key="live" title={t("portal2.live.title")} className="flex flex-col" aside={sessions.length > 1 ? <Link href="/live" className="-my-2 inline-flex min-h-11 items-center text-[16px] text-brand-700 underline underline-offset-4">{t("portal2.live.all")}</Link> : null}>
        <p className="text-[17px] leading-snug">{friendlyTime(live.startsAt, lang)}</p>
        <p className="mb-6 mt-1 text-[17px] leading-snug text-slate-700">{live.title}</p>
        {live.cancelled ? (
          <p className="mt-auto bg-paper px-4 py-3 text-[16px]">{t("portal2.live.cancelled")}</p>
        ) : live.joinUrl ? (
          <a href={live.joinUrl} target="_blank" rel="noopener noreferrer" className={`${cardButton} bg-brand-600 text-white hover:bg-brand-700`}>
            {t("portal2.live.join")}
          </a>
        ) : live.canCancel ? (
          <ActButton key="cancel" action={cancelBookingAction.bind(null, live.id)} label={t("portal2.live.booked")} done={t("portal2.live.cancelDone")} className={`${cardButton} bg-paper text-brand-700 hover:bg-slate-200`} {...act} />
        ) : live.booked ? (
          <p className="mt-auto bg-paper px-4 py-3 text-[16px]">{t("portal2.live.linkSoon")}</p>
        ) : live.seatsLeft > 0 ? (
          <ActButton key="book" action={bookLiveSessionAction.bind(null, live.id)} label={t("portal2.live.book")} done={t("portal2.live.bookDone")} className={dark} {...act} />
        ) : (
          <p className="mt-auto bg-paper px-4 py-3 text-[16px]">{t("portal2.live.full")}</p>
        )}
      </Panel>,
    );
  }
  if (mark) {
    cards.push(
      <Panel key="mark" title={t("portal2.mark.title")} className="flex flex-col" aside={<span className="text-[17px] font-medium">{n(mark.score)}/{n(mark.maxScore)}</span>}>
        <p className="text-[16px] text-slate-700">{mark.title}</p>
        <p className="mb-6 mt-2 line-clamp-4 text-[17px] leading-relaxed">{mark.feedback ? `“${mark.feedback}”` : t("portal2.mark.noWords")}</p>
        <Link href={`/dashboard/assignments#a-${mark.assignmentId}`} className={dark}>{t("portal2.mark.open")}</Link>
      </Panel>,
    );
  }
  if (open) {
    cards.push(
      <Panel key="open" title={t("portal2.open.title")} className="flex flex-col">
        <p className="text-[17px] leading-snug">{open.title}</p>
        <p className="mb-6 mt-1 text-[16px] text-slate-700">{open.dueAt ? `${t("portal.assignments.due")}: ${friendlyTime(open.dueAt, lang)}` : t("portal2.open.noDue")}</p>
        <Link href={`/dashboard/assignments#a-${open.id}`} className={dark}>{t("portal2.open.write")}</Link>
      </Panel>,
    );
  }
  if (answers.length > 0) {
    cards.push(
      <Panel key="answers" title={t("portal2.answers.title")}>
        <ul className="divide-y divide-slate-200">
          {answers.map((a) => (
            <li key={a.id} className="py-4 first:pt-0 last:pb-0">
              <p className="line-clamp-2 text-[16px] text-slate-700">{a.body}</p>
              <p className="mt-1.5 line-clamp-6 whitespace-pre-line text-[17px] leading-relaxed">{a.answer}</p>
              <Link href={`/learn/${encodeURIComponent(a.courseSlug)}/${encodeURIComponent(a.lessonId)}`} className="mt-1 inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline">
                {a.lessonTitle}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>,
    );
  }
  if (notices.length > 0) {
    cards.push(
      <Panel key="notices" title={t("portal2.notices.title")}>
        <ul className="divide-y divide-slate-200">
          {notices.map((notice) => (
            <li key={notice.id} className="py-4 first:pt-0 last:pb-0">
              <p className="text-[15px] text-slate-600">
                {t(`portal.kind.${notice.kind}` as MessageKey)}, {formatDate(notice.publishedAt, lang)}
              </p>
              <p className="mt-0.5 text-[17px] font-medium leading-snug">{notice.title}</p>
              {notice.body.length > 200 ? (
                <details className="mt-1 text-[16px] leading-relaxed text-slate-700">
                  <summary className="flex min-h-11 items-center gap-2 font-medium text-brand-700">
                    {t("portal2.notices.read")}
                    <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
                  </summary>
                  <p className="whitespace-pre-line break-words">{notice.body}</p>
                </details>
              ) : notice.body ? (
                <p className="mt-1 whitespace-pre-line break-words text-[16px] leading-relaxed text-slate-700">{notice.body}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>,
    );
  }

  return (
    <main className="space-y-5">
      {courses.length > 1 ? (
        <nav aria-label={t("portal2.switch")} className="flex flex-wrap gap-2">
          {courses.map((c) => (
            <Link
              key={c.id}
              href={`/dashboard?course=${encodeURIComponent(c.slug)}`}
              scroll={false}
              aria-current={c.id === course.id ? "true" : undefined}
              className={`flex min-h-11 items-center px-4 py-2 text-[16px] leading-snug transition-colors ${c.id === course.id ? "bg-ink text-white" : "bg-white text-slate-950 hover:bg-slate-200"}`}
            >
              {c.title}
            </Link>
          ))}
        </nav>
      ) : null}
      {job()}
      {course && pending.length > 0 ? (
        <div className="space-y-3 bg-white px-5 py-4 text-[16px] leading-relaxed">
          {pending.map((o) => (
            <div key={o.orderId}>
              <Link href={`/courses/${encodeURIComponent(o.courseSlug)}`} className="font-medium underline-offset-4 hover:text-brand-700 hover:underline">
                {o.courseTitle}
              </Link>
              <Pay amount={toSend(o.amountBdt)} how={contact.payment} className="border-brand-600" />
            </div>
          ))}
          <p>{t("portal2.job.pendingSub")}</p>
        </div>
      ) : null}
      {course || week.some((d) => d.seconds > 0) ? (
        // Wide screens have the week in the sidebar.
        <div className="bg-ink p-3 text-white lg:hidden">
          <WeekStrip week={week} streak={streak} />
        </div>
      ) : null}
      {map && map.modules.length > 0 ? (
        <LearningMap
          key={map.slug}
          map={map}
          lang={lang}
          labels={labels}
          lessonHref={course ? `/learn/${slug}/` : `/preview/${slug}/`}
          waitHref={course && next ? `/learn/${slug}/${encodeURIComponent(next.id)}` : `/courses/${slug}`}
        />
      ) : null}
      {cards.length > 0 ? <div className="grid gap-5 tb:grid-cols-2 tb:[&>*:last-child:nth-child(odd)]:col-span-2">{cards}</div> : null}
    </main>
  );
}
