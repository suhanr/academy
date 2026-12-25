import type { Metadata } from "next";
import Link from "next/link";
import { Bar, Empty, PageHead } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatDate, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { getFeaturedSlug } from "@/server/home/featured";
import { listCertificates } from "@/server/portal/overview";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("portal.certificates.title") };
}

export default async function CertificatesPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [courses, featured] = await Promise.all([listCertificates(user.id), getFeaturedSlug()]);
  const n = (v: number) => formatNumber(v, lang);
  return (
    <main className="space-y-6">
      <PageHead title={t("portal.certificates.title")} intro={t("portal.certificates.intro")} />
      {courses.length === 0 ? (
        <Empty>
          <p>{t("dashboard.empty")}</p>
          <Link href={featured ? `/courses/${featured}` : "/courses"} className="btn-gloss">
            {t("portal.start")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </Empty>
      ) : null}
      <ul className="space-y-4">
        {courses.map((c) => {
          const ready = c.code !== null || (c.total > 0 && c.completed >= c.total);
          return ready ? (
            <li key={c.courseId} className="flex flex-col gap-6 bg-ink p-6 text-white tb:flex-row tb:items-end tb:justify-between tb:p-8">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[16px] text-white/85">
                  <Icon name="award" className="h-5 w-5" />
                  {t("portal2.cert.ready")}
                </p>
                <h2 className="jost mt-2 break-words text-[28px] leading-[1.25]! tb:text-[36px]">{c.title}</h2>
                {c.code && c.issuedAt ? (
                  <p className="mt-2 text-[16px] text-white/85">
                    {formatDate(c.issuedAt, lang)}, {t("portal2.cert.code")}:{" "}
                    <Link href={`/verify/${encodeURIComponent(c.code)}`} className="whitespace-nowrap underline underline-offset-4 hover:text-sky">
                      {c.code}
                    </Link>
                  </p>
                ) : null}
              </div>
              <Link href={`/certificate/${encodeURIComponent(c.slug)}`} className="btn-light min-h-14! shrink-0 px-7! text-[17px]">
                {t("portal.certificates.open")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
            </li>
          ) : (
            <li key={c.courseId} className="bg-white p-5 tb:p-6">
              <h2 className="text-[22px] leading-snug">{c.title}</h2>
              {c.total > 0 ? (
                <>
                  <Bar percent={(c.completed / c.total) * 100} label={c.title} className="mt-4" />
                  <p className="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-[16px] text-slate-700">
                    <span>{t("portal2.cert.left").replace("{n}", n(c.total - c.completed))}</span>
                    <Link href={`/learn/${encodeURIComponent(c.slug)}`} className="inline-flex min-h-11 items-center gap-2 font-medium text-brand-700 hover:underline">
                      {t(c.completed > 0 ? "dashboard.continue" : "course.startLearning")}
                      <span className="sr-only">: {c.title}</span>
                      <Icon name="arrowRight" className="h-4 w-4" />
                    </Link>
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[16px] text-slate-700">{t("portal2.job.soonSub")}</p>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
