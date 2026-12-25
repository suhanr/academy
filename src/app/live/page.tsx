import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHead } from "@/components/home/Section";
import { LearnActionButton } from "@/components/learn/CompleteButton";
import { Icon } from "@/components/ui/Icon";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { getCurrentUser } from "@/server/auth/guards";
import { bookLiveSessionAction, cancelBookingAction } from "@/server/learning/actions";
import { learnErrors } from "@/server/learning/error-key";
import { JOIN_WINDOW_BEFORE_MS, listLiveSessionsForStudent } from "@/server/learning/live";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("live.title"), robots: { index: false, follow: false } };
}

export default async function LivePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/live");
  const lang = await getLang();
  const t = getT(lang);
  const errors = learnErrors(t);
  const sessions = await listLiveSessionsForStudent(user.id);
  const minutes = (n: number) => `${formatNumber(n, lang)} ${t("admin.lessons.minutes")}`;

  return (
    <main className="bg-paper text-slate-950">
      <PageHead crumb={t("nav.live")} title={t("live.title")} lead={t("live.intro")} />
      <div className="px-page pb-24 pt-10 dt:pt-16">
        {sessions.length === 0 ? (
          <div className="max-w-xl">
            <p className="text-[22px] font-medium leading-snug">{t("live.empty")}</p>
            <p className="mt-3 text-[17px] leading-[1.6] text-[#303a49]">{t("public.live.none")}</p>
            <Link href="/dashboard" className="btn-ink mt-7 h-[54px]">
              {t("nav.dashboard")}
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <ul className="border-b border-slate-950/16">
            {sessions.map((s) => (
              <li key={s.id} className="grid gap-x-10 gap-y-5 border-t border-slate-950/16 py-8 dt:grid-cols-[1fr_22rem]">
                <div className="min-w-0">
                  <p className="label break-words text-brand-600">{s.courseTitle}</p>
                  <h2 className="mt-2 break-words text-[24px] font-medium leading-snug tb:text-[30px]">{s.title}</h2>
                  <p className="mt-2 text-[17px] text-[#303a49]">
                    {formatDateTime(s.startsAt, lang)} · {minutes(s.durationMin)}
                  </p>
                  {s.description ? <p className="mt-4 max-w-2xl whitespace-pre-wrap break-words text-[17px] leading-[1.6] text-[#303a49]">{s.description}</p> : null}
                </div>
                <div className="space-y-4 self-start">
                  {s.cancelled ? (
                    <p className="inline-block bg-red-50 px-3 py-1.5 text-[16px] font-medium text-red-800">{t("live.cancelled")}</p>
                  ) : s.booked ? (
                    <>
                      <p className="flex items-center gap-2 text-[16px] font-medium text-brand-700">
                        <Icon name="check" className="h-5 w-5" />
                        {t("live.booked")}
                      </p>
                      {s.joinUrl ? (
                        <a href={s.joinUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-[56px] items-center justify-between gap-4 bg-brand-600 px-5 text-[17px] font-medium text-white transition-colors hover:bg-brand-700">
                          {t("live.join")}
                          <Icon name="arrowRight" className="h-5 w-5" />
                        </a>
                      ) : (
                        <p className="text-[16px] leading-[1.6] text-[#303a49]">
                          {t("live.joinLater")} ({minutes(Math.round(JOIN_WINDOW_BEFORE_MS / 60_000))})
                        </p>
                      )}
                      {s.canCancel ? <LearnActionButton action={cancelBookingAction.bind(null, s.id)} label={t("live.cancelSeat")} pendingLabel={t("learn.working")} errors={errors} variant="secondary" /> : null}
                    </>
                  ) : s.seatsLeft > 0 ? (
                    <>
                      <LearnActionButton action={bookLiveSessionAction.bind(null, s.id)} label={t("live.book")} pendingLabel={t("learn.working")} errors={errors} />
                      <p className="text-[16px] text-[#303a49]">
                        {formatNumber(s.seatsLeft, lang)} {t("live.seatsLeft")}
                      </p>
                    </>
                  ) : (
                    <p className="inline-block bg-slate-950/8 px-3 py-1.5 text-[16px] font-medium">{t("live.full")}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
