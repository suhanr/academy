import { LogoMark } from "@/components/ui/Logo";
import { formatDate } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { CertificateView } from "@/server/certificates/service";

/** The printable certificate (one landscape page). Pure presentation. */
export function CertificateSheet({ cert, lang, t, verifyUrl }: { cert: CertificateView; lang: Lang; t: (key: MessageKey) => string; verifyUrl: string }) {
  const facts: Array<[MessageKey, string]> = [
    ["cert.issuedOn", formatDate(cert.issuedAt, lang)],
    ["cert.code", cert.code],
    ["cert.verifyAt", verifyUrl],
  ];
  return (
    <article className="flex w-full flex-col border border-slate-300 border-t-[12px] border-t-brand-600 bg-white p-6 text-slate-950 [print-color-adjust:exact] tb:aspect-[1.414] tb:p-14 print:aspect-auto print:h-[180mm] print:p-[14mm]">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <p className="flex items-center gap-3 text-[20px] font-medium">
          <LogoMark className="h-9 w-9" />
          {t("brand.name")}
        </p>
        <h1 className="text-[17px] text-slate-600">{t("cert.title")}</h1>
      </header>
      <div className="my-auto py-12 tb:py-8">
        <p className="text-[17px] text-slate-600">{t("cert.presented")}</p>
        <p className="jost mt-3 break-words text-[38px] font-medium! normal-case! leading-[1.15]! tb:text-[64px]">{cert.holderName}</p>
        <p className="mt-6 text-[17px] text-slate-600">{t("cert.completed")}</p>
        <p className="mt-2 max-w-[40rem] break-words text-[22px] font-medium leading-snug text-brand-700 tb:text-[28px]">{cert.courseTitle}</p>
      </div>
      {cert.instructorName ? <p className="mb-6 w-fit border-t border-slate-950 pt-2 text-[16px] font-medium">{cert.instructorName}</p> : null}
      <dl className="grid gap-4 border-t border-slate-300 pt-5 tb:grid-cols-[auto_auto_1fr] tb:gap-10">
        {facts.map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="text-[14px] text-slate-600">{t(key)}</dt>
            <dd className="mt-1 break-words text-[16px] font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
