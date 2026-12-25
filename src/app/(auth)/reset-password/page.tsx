import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { FormField } from "@/components/FormField";
import { FormNotice } from "@/components/FormNotice";
import { getLang, getT } from "@/lib/i18n";
import type { ActionResult } from "@/server/auth/action-result";
import { resetPasswordAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";

// The reset token is in the URL: never leak it through the Referer header.
export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("auth.resetTitle"), referrer: "no-referrer", robots: { index: false } };
}

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** The field can be shown while typing, so the password is asked once; the action still wants it twice. */
async function resetAction(form: FormData): Promise<ActionResult> {
  "use server";
  form.set("confirmPassword", form.get("password") ?? "");
  return resetPasswordAction(form);
}

export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const t = getT(await getLang());
  const { token } = await searchParams;
  return (
    <AuthShell title={t("auth.resetTitle")}>
      {typeof token === "string" && token.length > 0 ? (
        <AuthForm action={resetAction} submitLabel={t("auth.resetSubmit")} pendingLabel={t("auth.pleaseWait")} errors={authFormErrors(t)}>
          <input type="hidden" name="token" value={token} />
          <FormField
            id="password"
            name="password"
            type="password"
            label={t("auth.newPassword")}
            autoComplete="new-password"
            maxLength={1024}
            hint={t("auth.passwordHint")}
            reveal={{ show: t("public.auth.show"), hide: t("public.auth.hide") }}
          />
        </AuthForm>
      ) : (
        <>
          <FormNotice tone="error">{t("auth.invalidToken")}</FormNotice>
          <Link href="/forgot-password" className="mt-4 inline-flex min-h-11 items-center text-[16px] font-medium text-brand-600 hover:underline">
            {t("public.auth.newLink")}
          </Link>
        </>
      )}
    </AuthShell>
  );
}
