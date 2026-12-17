import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { formatDate } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { findCertificateByCode } from "@/server/certificates/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Certificate verification", robots: { index: false, follow: false } };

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

  return (
    <main className="mx-auto max-w-lg px-3.5 py-14 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">{t("verify.title")}</h1>
        {cert ? (
          <>
            <p role="status" className="mt-4 flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 p-3 font-semibold text-green-800">
              <Icon name="check" className="h-5 w-5" />
              {t("verify.valid")}
            </p>
            <dl className="mt-6 space-y-4 text-sm">
              <div>
                <dt className="text-slate-500">{t("verify.holder")}</dt>
                <dd className="mt-0.5 text-lg font-semibold">{cert.holderName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t("verify.course")}</dt>
                <dd className="mt-0.5 font-semibold">{cert.courseTitle}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t("cert.issuedOn")}</dt>
                <dd className="mt-0.5 font-semibold">{formatDate(cert.issuedAt, lang)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t("cert.code")}</dt>
                <dd className="mt-0.5 font-mono font-semibold">{cert.code}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">
            {t("verify.invalid")}
          </p>
        )}
        <Link href="/verify" className="mt-6 inline-block text-sm font-semibold text-brand-700 hover:underline">
          {t("verify.check")}
        </Link>
      </div>
    </main>
  );
}
