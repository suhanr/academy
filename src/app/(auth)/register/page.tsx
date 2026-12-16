import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { AuthForm } from "@/components/AuthForm";
import { FormField } from "@/components/FormField";
import { getLang, getT } from "@/lib/i18n";
import { registerAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";

export default async function RegisterPage() {
  const t = getT(await getLang());
  return (
    <AuthShell title={t("auth.registerTitle")}>
      <AuthForm
        action={registerAction}
        submitLabel={t("auth.submitRegister")}
        pendingLabel={t("auth.pleaseWait")}
        errors={authFormErrors(t)}
        successMessage={t("auth.verifyEmailSent")}
      >
        <FormField id="name" name="name" label={t("auth.name")} autoComplete="name" maxLength={100} />
        <FormField id="email" name="email" type="email" label={t("auth.email")} autoComplete="email" maxLength={254} />
        <FormField
          id="password"
          name="password"
          type="password"
          label={t("auth.password")}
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
      <p className="text-sm">
        <Link href="/login" className="font-medium text-indigo-700 hover:underline">
          {t("auth.haveAccount")}
        </Link>
      </p>
    </AuthShell>
  );
}
