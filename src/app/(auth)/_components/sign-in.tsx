import type { Metadata } from "next";
import { env } from "@/lib/env";
import { getLang, getT } from "@/lib/i18n";
import { pageMeta, SITE_NAME } from "@/lib/page-meta";
import { loginAction, registerAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";
import { safeNextPath } from "@/server/auth/redirect";
import { LoginScreen } from "./LoginScreen";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export async function signInMeta(page: "login" | "register"): Promise<Metadata> {
  const lang = await getLang();
  const t = getT(lang);
  return page === "login"
    ? pageMeta({ title: t("public.auth.tabLogin"), description: t("public.meta.loginBody"), path: "/login", lang })
    : pageMeta({ title: t("public.auth.tabRegister"), description: t("public.meta.registerBody"), path: "/register", lang });
}

/** /login and /register are the same screen; the address decides which form is on it. */
export async function SignIn({ searchParams }: { searchParams: SearchParams }) {
  const t = getT(await getLang());
  const params = await searchParams;
  const mails = env.MAIL_TRANSPORT !== "disabled";
  return (
    <LoginScreen
      next={safeNextPath(params.next)}
      notice={params.reset ? t("auth.resetDone") : params.verified ? t("auth.verifyDone") : null}
      loginAction={loginAction}
      registerAction={registerAction}
      text={{
        tabs: t("public.auth.tabs"),
        login: { title: t("public.auth.loginHead"), pageTitle: `${t("public.auth.tabLogin")} · ${SITE_NAME}`, tab: t("public.auth.tabLogin"), submit: t("auth.submitLogin") },
        register: {
          title: t("public.auth.registerHead"),
          pageTitle: `${t("public.auth.tabRegister")} · ${SITE_NAME}`,
          tab: t("public.auth.tabRegister"),
          submit: t("auth.submitRegister"),
          sentTitle: t("public.auth.sentTitle"),
          sent: t("public.auth.sentBody"),
          nameHint: t("public.auth.nameHint"),
          passwordHint: t("auth.passwordHint"),
        },
        name: t("auth.name"),
        email: t("auth.email"),
        password: t("auth.password"),
        show: t("public.auth.show"),
        hide: t("public.auth.hide"),
        wait: t("auth.pleaseWait"),
        forgot: t("auth.forgotPassword"),
        safety: mails ? `${t("public.auth.devices")} ${t("public.auth.deviceMail")}` : t("public.auth.devices"),
        errors: authFormErrors(t),
      }}
    />
  );
}
