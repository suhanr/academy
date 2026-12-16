import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { AuthForm } from "@/components/AuthForm";
import { FormField } from "@/components/FormField";
import { getLang, getT } from "@/lib/i18n";
import { forgotPasswordAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";

export default async function ForgotPasswordPage() {
  const t = getT(await getLang());
  return (
    <AuthShell title={t("auth.forgotTitle")}>
      <p className="text-sm text-slate-700">{t("auth.forgotIntro")}</p>
      <AuthForm
        action={forgotPasswordAction}
        submitLabel={t("auth.forgotSubmit")}
        pendingLabel={t("auth.pleaseWait")}
        errors={authFormErrors(t)}
        successMessage={t("auth.forgotSent")}
      >
        <FormField id="email" name="email" type="email" label={t("auth.email")} autoComplete="email" maxLength={254} />
      </AuthForm>
      <p className="text-sm">
        <Link href="/login" className="font-medium text-indigo-700 hover:underline">
          {t("auth.haveAccount")}
        </Link>
      </p>
    </AuthShell>
  );
}
