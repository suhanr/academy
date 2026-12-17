import Link from "next/link";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { formatDate } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { getCurrentUser } from "@/server/auth/guards";
import { learnErrors } from "@/server/learning/error-key";
import { listRequestsForStudent, REQUEST_LIMITS } from "@/server/study/requests";
import { requestCourseAction } from "@/server/study/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Request a course" };

export default async function RequestCoursePage() {
  const user = await getCurrentUser();
  const lang = await getLang();
  const t = getT(lang);
  const mine = user ? await listRequestsForStudent(user.id) : [];
  const tone = { OPEN: "text-amber-700", PLANNED: "text-brand-700", DONE: "text-emerald-700", DECLINED: "text-slate-500" } as const;

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-3.5 py-10 sm:px-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("request.title")}</h1>
        <p className="text-slate-700">{t("request.intro")}</p>
      </header>

      {user ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <AdminForm
            action={requestCourseAction}
            submitLabel={t("request.submit")}
            pendingLabel={t("learn.working")}
            successMessage={t("request.sent")}
            errors={learnErrors(t)}
            resetOnSuccess
          >
            <AdminField id="request-title" name="title" label={t("request.fieldTitle")} required maxLength={REQUEST_LIMITS.title} />
            <AdminField id="request-details" name="details" label={t("request.fieldDetails")} kind="textarea" rows={5} maxLength={REQUEST_LIMITS.details} />
          </AdminForm>
        </section>
      ) : (
        <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 bg-white p-6">
          <p className="text-slate-700">{t("request.loginFirst")}</p>
          <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700">
            {t("nav.login")}
          </Link>
        </div>
      )}

      {mine.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-lg font-bold">{t("request.mine")}</h2>
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {mine.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span className="font-medium">{r.title}</span>
                <span className="flex items-center gap-3">
                  <span className="text-slate-500">{formatDate(r.createdAt, lang)}</span>
                  <span className={`font-semibold ${tone[r.status]}`}>{t(`request.status.${r.status}` as MessageKey)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
