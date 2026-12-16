import type { Metadata } from "next";
import Link from "next/link";
import { getLang, getT } from "@/lib/i18n";
import { verifyEmailAction } from "@/server/auth/actions";

// The verification token is in the URL: never leak it through the Referer header.
export const metadata: Metadata = { referrer: "no-referrer" };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// Rendering this page (a GET) changes nothing, so mail scanners and link prefetchers cannot
// burn the single-use token. The address is confirmed by the button, a POST server action.
export default async function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
  const t = getT(await getLang());
  const { token, error } = await searchParams;
  const canConfirm = typeof token === "string" && token.length > 0 && !error;

  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <h1 className="text-2xl font-bold">{t("auth.verifyTitle")}</h1>
      {canConfirm ? (
        <form action={verifyEmailAction} className="space-y-4">
          <p className="text-sm text-slate-700">{t("auth.verifyPrompt")}</p>
          <input type="hidden" name="token" value={token} />
          <button
            type="submit"
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
          >
            {t("auth.verifyConfirm")}
          </button>
        </form>
      ) : (
        <>
          <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {t("auth.verifyFailed")}
          </p>
          <p className="flex flex-col gap-2 text-sm">
            <Link href="/login" className="underline">
              {t("auth.submitLogin")}
            </Link>
            <Link href="/register" className="underline">
              {t("auth.noAccount")}
            </Link>
          </p>
        </>
      )}
    </main>
  );
}
