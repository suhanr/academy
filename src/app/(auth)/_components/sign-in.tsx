import type { Metadata } from "next";
import { env } from "@/lib/env";
import { getLang, getT } from "@/lib/i18n";
import { sitePageMeta } from "@/lib/site-meta";
import { loginAction, registerAction } from "@/server/auth/actions";
import { authFormErrors } from "@/server/auth/form-messages";
import { safeNextPath } from "@/server/auth/redirect";
import { getBrand, getSite } from "@/server/site/mode";
import { LoginScreen } from "./LoginScreen";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export async function signInMeta(page: "login" | "register"): Promise<Metadata> {
  const t = getT(await getLang());
  const live = (await getSite()) === "live";
  return page === "login"
    ? sitePageMeta({ title: t("public.auth.tabLogin"), description: t(live ? "class.login.meta" : "public.meta.loginBody"), path: "/login" })
    : sitePageMeta({ title: t("public.auth.tabRegister"), description: t("public.meta.registerBody"), path: "/register" });
}

/** /login and /register are the same screen; the address decides which form is on it. */
export async function SignIn({ searchParams }: { searchParams: SearchParams }) {
  const lang = await getLang();
  const t = getT(lang);
  const [brand, site] = await Promise.all([getBrand(lang), getSite()]);
  const live = site === "live";
  const params = await searchParams;
  const mails = env.MAIL_TRANSPORT !== "disabled";
  return (
    <LoginScreen
      admit={live ? { ask: t("class.login.ask"), label: t("class.cta.admit") } : null}
      next={safeNextPath(params.next)}
      notice={params.reset ? t("auth.resetDone") : params.verified ? t("auth.verifyDone") : null}
      loginAction={loginAction}
      registerAction={registerAction}
      text={{
        tabs: t("public.auth.tabs"),
        login: { title: t(live ? "class.login.head" : "public.auth.loginHead"), pageTitle: `${t("public.auth.tabLogin")} · ${brand}`, tab: t("public.auth.tabLogin"), submit: t("auth.submitLogin") },
        register: {
          title: t("public.auth.registerHead"),
          pageTitle: `${t("public.auth.tabRegister")} · ${brand}`,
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
