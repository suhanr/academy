import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { FormField } from "@/components/FormField";
import { PageHead } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { formatDate } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { pageMeta } from "@/lib/page-meta";
import { getCurrentUser } from "@/server/auth/guards";
import { learnErrors } from "@/server/learning/error-key";
import { requestCourseAction } from "@/server/study/actions";
import { listRequestsForStudent, REQUEST_LIMITS } from "@/server/study/requests";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const t = getT(lang);
  return pageMeta({ title: t("request.title"), description: t("public.meta.requestBody"), path: "/courses/request", lang });
}

const STATUS_LOOK = { OPEN: "bg-slate-950/8 text-slate-950", PLANNED: "bg-brand-50 text-brand-700", DONE: "bg-brand-600 text-white", DECLINED: "bg-slate-950/8 text-[#3f4654]" } as const;

export default async function RequestCoursePage() {
  const user = await getCurrentUser();
  const lang = await getLang();
  const t = getT(lang);
  const mine = user ? await listRequestsForStudent(user.id) : [];

  return (
    <main className="bg-paper text-slate-950">
      <PageHead
        crumb={
          <Link href="/courses" className="-my-3 inline-block py-3 underline-offset-4 hover:underline">
            {t("courses.title")}
          </Link>
        }
        title={t("request.title")}
        lead={t("request.intro")}
      />
      <div className={`grid gap-14 px-page pb-24 pt-10 dt:pt-16 ${mine.length > 0 ? "dt:grid-cols-[7fr_5fr]" : ""}`}>
        <section aria-label={t("request.title")} className="max-w-3xl self-start bg-white p-6 tb:p-10">
          {user ? (
            <AuthForm action={requestCourseAction} submitLabel={t("request.submit")} pendingLabel={t("learn.working")} successMessage={t("request.sent")} errors={learnErrors(t)} again>
              <FormField id="request-title" name="title" label={t("request.fieldTitle")} autoComplete="off" minLength={3} maxLength={REQUEST_LIMITS.title} />
              <FormField id="request-details" name="details" label={t("request.fieldDetails")} rows={4} required={false} maxLength={REQUEST_LIMITS.details} />
            </AuthForm>
          ) : (
            <>
              <p className="text-[18px] leading-[1.6] text-[#303a49]">{t("request.loginFirst")}</p>
              <Link href="/login?next=/courses/request" className="mt-7 flex min-h-[56px] items-center justify-between gap-4 bg-brand-600 px-5 text-[17px] font-medium text-white transition-colors hover:bg-brand-700">
                {t("nav.login")}
                <Icon name="arrowRight" className="h-5 w-5" />
              </Link>
            </>
          )}
        </section>

        {mine.length > 0 ? (
          <section aria-labelledby="mine-title">
            <h2 id="mine-title" className="text-[24px] font-medium">
              {t("request.mine")}
            </h2>
            <ul className="mt-5 border-b border-slate-950/16">
              {mine.map((r) => (
                <li key={r.id} className="border-t border-slate-950/16 py-4">
                  <p className="break-words text-[17px] font-medium leading-snug">{r.title}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-[#3f4654]">
                    <span className={`px-2 py-0.5 font-medium ${STATUS_LOOK[r.status]}`}>{t(`request.status.${r.status}` as MessageKey)}</span>
                    {formatDate(r.createdAt, lang)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  );
}
