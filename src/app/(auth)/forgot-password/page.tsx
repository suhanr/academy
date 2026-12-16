import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { FormField } from "@/components/FormField";
import { getLang, getT } from "@/lib/i18n";
import { forgotPasswordAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";

export default async function ForgotPasswordPage() {
  const t = getT(await getLang());
  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <h1 className="text-2xl font-bold">{t("auth.forgotTitle")}</h1>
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
        <Link href="/login" className="underline">
          {t("auth.haveAccount")}
        </Link>
      </p>
    </main>
  );
}
