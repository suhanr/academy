import Link from "next/link";
import { LearnActionButton } from "@/components/learn/CompleteButton";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { bookLiveSessionAction, cancelBookingAction } from "@/server/learning/actions";
import { learnErrors } from "@/server/learning/error-key";
import { JOIN_WINDOW_BEFORE_MS, listLiveSessionsForStudent } from "@/server/learning/live";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function LivePage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const errors = learnErrors(t);
  const sessions = await listLiveSessionsForStudent(user.id);
  const minutes = Math.round(JOIN_WINDOW_BEFORE_MS / 60_000);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-3.5 py-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">{t("live.title")}</h1>
        <p className="text-slate-700">{t("live.intro")}</p>
      </header>
      {sessions.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed border-slate-300 p-6">
          <p className="text-slate-700">{t("live.empty")}</p>
          <Link href="/dashboard" className="font-medium text-brand-700 underline">
            {t("nav.dashboard")}
          </Link>
        </div>
      ) : null}
      <ul className="space-y-4">
        {sessions.map((s) => (
          <li key={s.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-brand-700">{s.courseTitle}</p>
                <h2 className="text-lg font-semibold">{s.title}</h2>
              </div>
              {s.cancelled ? (
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">{t("live.cancelled")}</span>
              ) : s.booked ? (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">✓ {t("live.booked")}</span>
              ) : null}
            </div>
            <p className="text-sm text-slate-700">
              {formatDateTime(s.startsAt, lang)} · {formatNumber(s.durationMin, lang)} {t("admin.lessons.minutes")}
            </p>
            {s.description ? <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{s.description}</p> : null}
            {!s.cancelled ? (
              <div className="flex flex-wrap items-center gap-3">
                {s.booked ? (
                  <>
                    {s.joinUrl ? (
                      <a
                        href={s.joinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-emerald-600 px-3.5 py-2 font-medium text-white hover:bg-emerald-700"
                      >
                        {t("live.join")}
                      </a>
                    ) : (
                      <p className="text-sm text-slate-600">
                        {t("live.joinLater")} ({formatNumber(minutes, lang)} {t("admin.lessons.minutes")})
                      </p>
                    )}
                    {s.canCancel ? (
                      <LearnActionButton
                        action={cancelBookingAction.bind(null, s.id)}
                        label={t("live.cancelSeat")}
                        pendingLabel={t("learn.working")}
                        errors={errors}
                        variant="secondary"
                      />
                    ) : null}
                  </>
                ) : s.seatsLeft > 0 ? (
                  <>
                    <LearnActionButton
                      action={bookLiveSessionAction.bind(null, s.id)}
                      label={t("live.book")}
                      pendingLabel={t("learn.working")}
                      errors={errors}
                    />
                    <span className="text-sm text-slate-600">
                      {formatNumber(s.seatsLeft, lang)} {t("live.seatsLeft")}
                    </span>
                  </>
                ) : (
                  <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700">{t("live.full")}</span>
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
