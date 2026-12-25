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
      <main className="px-page py-16 tb:py-24">
        <Icon name="award" className="h-10 w-10 text-brand-600" />
        <h1 className="mt-5 max-w-[34rem] text-[26px] leading-snug tb:text-[32px]">{t("cert.notReady")}</h1>
        <Link href={`/learn/${encodeURIComponent(slug)}`} className="btn-gloss mt-8 h-[52px]">
          {t("course.startLearning")}
          <Icon name="arrowRight" className="h-4 w-4" />
        </Link>
      </main>
    );
  }
  const host = (await headers()).get("host") ?? "";
  const verifyUrl = `${host}/verify/${cert.code}`;

  return (
    <main className="mx-auto max-w-[64rem] px-3.5 py-8 tb:px-8 tb:py-12 print:max-w-none print:p-0">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard" className="flex min-h-11 items-center gap-2 text-[16px] font-medium text-slate-700 hover:text-brand-700">
          <Icon name="arrowLeft" className="h-4 w-4" />
          {t("cert.backToDashboard")}
        </Link>
        <PrintButton label={t("cert.print")} />
      </div>
      <CertificateSheet cert={cert} lang={lang} t={t} verifyUrl={verifyUrl} />
    </main>
  );
}
