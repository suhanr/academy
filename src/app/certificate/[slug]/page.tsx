import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CertificateSheet } from "@/components/certificate/CertificateSheet";
import { PrintButton } from "@/components/certificate/PrintButton";
import { Icon } from "@/components/ui/Icon";
import { db } from "@/lib/db";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { requireUser } from "@/server/auth/guards";
import { getOrIssueCertificate } from "@/server/certificates/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Certificate", robots: { index: false, follow: false } };

export default async function CertificatePage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const slug = safeDecodeSlug((await params).slug);
  if (slug === null) notFound();
  const course = await db.course.findUnique({ where: { slug }, select: { id: true } });
  if (!course) notFound();
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: course.id } },
    select: { id: true },
  });
  if (!enrollment) notFound();

  const lang = await getLang();
  const t = getT(lang);
  const cert = await getOrIssueCertificate(user.id, course.id);
  if (!cert) {
    return (
      <main className="mx-auto max-w-xl px-3.5 py-16 text-center">
        <Icon name="award" className="mx-auto h-10 w-10 text-slate-400" />
        <p className="mt-4 text-slate-800">{t("cert.notReady")}</p>
        <Link href={`/learn/${encodeURIComponent(slug)}`} className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700">
          {t("course.startLearning")}
        </Link>
      </main>
    );
  }
  const host = (await headers()).get("host") ?? "";
  const verifyUrl = `${host}/verify/${cert.code}`;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-3.5 py-8 sm:px-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline">
          <Icon name="arrowLeft" className="h-4 w-4" />
          {t("cert.backToDashboard")}
        </Link>
        <PrintButton label={t("cert.print")} />
      </div>
      <CertificateSheet cert={cert} lang={lang} t={t} verifyUrl={verifyUrl} />
    </main>
  );
}
