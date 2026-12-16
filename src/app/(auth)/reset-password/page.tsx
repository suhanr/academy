import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { AuthForm } from "@/components/AuthForm";
import { FormField } from "@/components/FormField";
import { getLang, getT } from "@/lib/i18n";
import { resetPasswordAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";

// The reset token is in the URL: never leak it through the Referer header.
export const metadata: Metadata = { referrer: "no-referrer" };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const t = getT(await getLang());
  const { token } = await searchParams;

  if (typeof token !== "string" || token.length === 0) {
    return (
      <AuthShell title={t("auth.resetTitle")}>
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {t("auth.invalidToken")}
        </p>
        <Link href="/forgot-password" className="text-sm underline">
          {t("auth.forgotPassword")}
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("auth.resetTitle")}>
      <AuthForm
        action={resetPasswordAction}
        submitLabel={t("auth.resetSubmit")}
        pendingLabel={t("auth.pleaseWait")}
        errors={authFormErrors(t)}
      >
        <input type="hidden" name="token" value={token} />
        <FormField
          id="password"
          name="password"
          type="password"
          label={t("auth.newPassword")}
          autoComplete="new-password"
          maxLength={1024}
          hint={t("auth.passwordHint")}
        />
        <FormField
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          label={t("auth.confirmPassword")}
          autoComplete="new-password"
          maxLength={1024}
        />
      </AuthForm>
    </AuthShell>
  );
}
