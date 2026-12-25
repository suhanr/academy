import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { FormNotice } from "@/components/FormNotice";
import { Icon } from "@/components/ui/Icon";
import { getLang, getT } from "@/lib/i18n";
import { verifyEmailAction } from "@/server/auth/actions";

// The verification token is in the URL: never leak it through the Referer header.
export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("auth.verifyTitle"), referrer: "no-referrer", robots: { index: false } };
}

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// Rendering this page (a GET) changes nothing, so mail scanners and link prefetchers cannot
// burn the single-use token. The address is confirmed by the button, a POST server action.
export default async function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
  const t = getT(await getLang());
  const { token, error } = await searchParams;
  const canConfirm = typeof token === "string" && token.length > 0 && !error;

  return (
    <AuthShell title={t("auth.verifyTitle")}>
      {canConfirm ? (
        <form action={verifyEmailAction} className="space-y-6">
          <p className="text-[17px] leading-[1.6] text-[#303a49]">{t("auth.verifyPrompt")}</p>
          <input type="hidden" name="token" value={token} />
          <button type="submit" className="flex h-[56px] w-full cursor-pointer items-center justify-between bg-brand-600 px-5 text-[17px] font-medium text-white transition-colors hover:bg-brand-700">
            {t("auth.verifyConfirm")}
            <Icon name="arrowRight" className="h-5 w-5" />
          </button>
        </form>
      ) : (
        <>
          <FormNotice tone="error">{t("auth.verifyFailed")}</FormNotice>
          <p className="mt-4 flex flex-wrap gap-x-6">
            <Link href="/login" className="inline-flex min-h-11 items-center text-[16px] font-medium text-brand-600 hover:underline">
              {t("public.auth.backToLogin")}
            </Link>
            <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-[16px] font-medium text-brand-600 hover:underline">
              {t("public.auth.newLink")}
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
