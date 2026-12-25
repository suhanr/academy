import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { ContactLines } from "@/components/ContactLines";
import { FormField } from "@/components/FormField";
import { FormNotice } from "@/components/FormNotice";
import { env } from "@/lib/env";
import { getLang, getT } from "@/lib/i18n";
import { forgotPasswordAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";
import { getContact } from "@/server/settings/contact";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("auth.forgotTitle"), robots: { index: false } };
}

export default async function ForgotPasswordPage() {
  const t = getT(await getLang());
  // With mail off the owner can still help: a temporary password from the admin portal.
  const contact = env.MAIL_TRANSPORT === "disabled" ? await getContact() : null;
  return (
    <AuthShell title={t("auth.forgotTitle")}>
      {contact ? (
        // Asking for an address here would promise a mail that cannot be sent.
        <FormNotice tone="info">
          {t(contact.phone || contact.email ? "public.auth.mailOffAsk" : "public.auth.mailOff")}
          <ContactLines contact={contact} t={t} className="mt-2" />
        </FormNotice>
      ) : (
        <div className="space-y-6">
          <p className="text-[17px] leading-[1.6] text-[#303a49]">{t("auth.forgotIntro")}</p>
          <AuthForm action={forgotPasswordAction} submitLabel={t("auth.forgotSubmit")} pendingLabel={t("auth.pleaseWait")} errors={authFormErrors(t)} successTitle={t("public.auth.sentTitle")} successMessage={t("auth.forgotSent")}>
            <FormField id="email" name="email" type="email" label={t("auth.email")} autoComplete="email" maxLength={254} />
          </AuthForm>
        </div>
      )}
      <Link href="/login" className="mt-4 flex w-fit min-h-11 items-center text-[16px] font-medium text-brand-600 hover:underline">
        {t("public.auth.backToLogin")}
      </Link>
    </AuthShell>
  );
}
