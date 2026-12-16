import { LogoMark } from "@/components/ui/Logo";
import { formatDate } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { CertificateView } from "@/server/certificates/service";

/** The printable certificate (landscape card). Pure presentation, shared by the owner page and the public check. */
export function CertificateSheet({
  cert,
  lang,
  t,
  verifyUrl,
}: {
  cert: CertificateView;
  lang: Lang;
  t: (key: MessageKey) => string;
  verifyUrl: string;
}) {
  return (
    <div className="mx-auto w-full max-w-4xl rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-500 to-fuchsia-500 p-2 shadow-lift print:shadow-none">
      <div className="relative overflow-hidden rounded-[1.25rem] bg-white px-6 py-10 text-center sm:px-14 sm:py-14">
        <div aria-hidden="true" className="absolute -left-16 -top-16 h-48 w-48 rounded-full bg-indigo-50" />
        <div aria-hidden="true" className="absolute -bottom-20 -right-16 h-56 w-56 rounded-full bg-violet-50" />
        <div className="relative">
          <LogoMark className="mx-auto h-14 w-14" />
          <p className="mt-3 text-sm font-semibold uppercase tracking-[0.25em] text-indigo-700">{t("brand.name")}</p>
          <h2 className="mt-6 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{t("cert.title")}</h2>
          <p className="mt-8 text-slate-600">{t("cert.presented")}</p>
          <p className="mx-auto mt-3 max-w-2xl break-words border-b-2 border-indigo-200 pb-3 text-3xl font-bold text-indigo-800 sm:text-4xl">{cert.holderName}</p>
          <p className="mt-6 text-slate-600">{t("cert.completed")}</p>
          <p className="mx-auto mt-3 max-w-2xl break-words text-2xl font-bold text-slate-900">{cert.courseTitle}</p>
          <dl className="mt-10 grid gap-6 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">{t("cert.issuedOn")}</dt>
              <dd className="mt-1 font-semibold text-slate-900">{formatDate(cert.issuedAt, lang)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">{t("cert.code")}</dt>
              <dd className="mt-1 font-mono font-semibold tracking-wider text-slate-900">{cert.code}</dd>
            </div>
            <div>
              <dt className="text-slate-500">{t("cert.verifyAt")}</dt>
              <dd className="mt-1 break-all font-semibold text-slate-900">{verifyUrl}</dd>
            </div>
          </dl>
          {cert.instructorName ? <p className="mt-8 text-sm text-slate-600">{cert.instructorName}</p> : null}
        </div>
      </div>
    </div>
  );
}
