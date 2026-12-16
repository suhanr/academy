import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { AuthForm } from "@/components/AuthForm";
import { FormField } from "@/components/FormField";
import { getLang, getT } from "@/lib/i18n";
import { loginAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";
import { safeNextPath } from "@/server/auth/redirect";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const t = getT(await getLang());
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const notice = params.reset ? t("auth.resetDone") : params.verified ? t("auth.verifyDone") : null;

  return (
    <AuthShell title={t("auth.loginTitle")}>
      {notice ? (
        <p role="status" className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          {notice}
        </p>
      ) : null}
      <AuthForm
        action={loginAction}
        submitLabel={t("auth.submitLogin")}
        pendingLabel={t("auth.pleaseWait")}
        errors={authFormErrors(t)}
      >
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <FormField id="email" name="email" type="email" label={t("auth.email")} autoComplete="email" maxLength={254} />
        <FormField
          id="password"
          name="password"
          type="password"
          label={t("auth.password")}
          autoComplete="current-password"
          maxLength={1024}
        />
      </AuthForm>
      <p className="flex flex-col gap-2 text-sm">
        <Link href="/forgot-password" className="font-medium text-indigo-700 hover:underline">
          {t("auth.forgotPassword")}
        </Link>
        <Link href="/register" className="font-medium text-indigo-700 hover:underline">
          {t("auth.noAccount")}
        </Link>
      </p>
    </AuthShell>
  );
}
