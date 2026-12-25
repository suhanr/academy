import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/home/Section";
import { Icon } from "@/components/ui/Icon";
import { formatDate } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { findCertificateByCode } from "@/server/certificates/service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  // A certificate carries a person's name: never in a search engine, whoever posts the link.
  return { title: getT(await getLang())("verify.title"), robots: { index: false, follow: false } };
}

export default async function VerifyCodePage({ params }: { params: Promise<{ code: string }> }) {
  const raw = (await params).code;
  let code = raw;
  try {
    code = decodeURIComponent(raw);
  } catch {
    // keep the raw value; the lookup simply will not match
  }
  const lang = await getLang();
  const t = getT(lang);
  const cert = await findCertificateByCode(code);
  const facts = cert
    ? [
        [t("verify.course"), cert.courseTitle],
        [t("cert.issuedOn"), formatDate(cert.issuedAt, lang)],
        [t("cert.code"), cert.code],
      ]
    : [];

  return (
    <main className="bg-ink text-white">
      <PageHead crumb={t("public.teacher.cert")} title={t("verify.title")}>
        <div className="mt-10 max-w-3xl bg-white p-6 text-slate-950 tb:p-10">
          {cert ? (
            <>
              <p role="status" className="flex items-center gap-3 text-[20px] font-medium text-brand-600">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-brand-600 text-white">
                  <Icon name="check" className="h-5 w-5" />
                </span>
                {t("verify.valid")}
              </p>
              <dl className="mt-8 border-b border-slate-950/16">
                <div className="pb-8">
                  <dt className="text-[15px] text-[#3f4654]">{t("verify.holder")}</dt>
                  <dd className="mt-1 break-words text-[32px] font-medium leading-tight tb:text-[44px]">{cert.holderName}</dd>
                </div>
                {facts.map(([label, value]) => (
                  <div key={label} className="flex flex-col gap-x-6 gap-y-1 border-t border-slate-950/16 py-4 tb:flex-row">
                    <dt className="w-44 shrink-0 text-[15px] leading-[1.7] text-[#3f4654]">{label}</dt>
                    <dd className="min-w-0 break-words text-[17px] font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p role="alert" className="flex items-start gap-3 text-[20px] font-medium leading-snug text-red-800">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-red-700 text-white">
                <Icon name="close" className="h-5 w-5" />
              </span>
              <span className="min-w-0 pt-1.5">{t("verify.invalid")}</span>
            </p>
          )}
          <Link href="/verify" className="mt-8 inline-flex min-h-11 items-center gap-2 text-[17px] font-medium text-brand-600 underline-offset-4 hover:underline">
            {t("public.verify.again")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </div>
      </PageHead>
    </main>
  );
}
