"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isLang, LANG_COOKIE, type Lang } from "@/lib/i18n";
import type { ActionResult } from "./action-result";
import { getClientIp } from "./client-ip";
import {
  clearChallengeCookie,
  clearSessionCookie,
  readChallengeToken,
  readDeviceToken,
  readSessionToken,
  setChallengeCookie,
  setSignInCookies,
} from "./cookies";
import type { SignInMeta } from "./devices";
import { authErrorKey } from "./error-key";
import { AuthError } from "./errors";
import { safeNextPath } from "./redirect";
import {
  defaultAuthDeps,
  finishLogin,
  login,
  registerUser,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  type SignedIn,
} from "./service";
import { logUnexpected } from "@/server/log";
import { getPublicSite } from "@/server/site/mode";
import { destroySession } from "./session";
import { CHALLENGE_TTL_SEC, dropChallenge } from "./two-step";

// Hard caps applied before anything reaches bcrypt or the database.
const emailField = z.string().max(254);
const passwordField = z.string().max(1024);

const registerForm = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailField,
  password: passwordField,
  // The sign-up form shows the password instead of asking twice; a form that does ask must match.
  confirmPassword: passwordField.nullable(),
});
const loginForm = z.object({ email: emailField, password: passwordField });
const codeForm = z.object({ code: z.string().max(64) });
const forgotForm = z.object({ email: emailField });
const resetForm = z.object({
  token: z.string().min(1).max(256),
  password: passwordField,
  confirmPassword: passwordField,
});
const tokenForm = z.object({ token: z.string().min(1).max(256) });

function fields(form: FormData, names: readonly string[]): Record<string, FormDataEntryValue | null> {
  return Object.fromEntries(names.map((n) => [n, form.get(n)]));
}

/** Expected AuthErrors are not logged; everything else goes through the shared first-line logger. */
function logIfUnexpected(action: string, e: unknown): void {
  if (e instanceof Error && e.name === "AuthError") return;
  logUnexpected(action, e);
}

async function clientIp(): Promise<string> {
  return getClientIp((await headers()).get("x-forwarded-for"));
}

/** Who is asking: what a finished sign-in records about the browser. */
async function signInMeta(): Promise<SignInMeta> {
  const h = await headers();
  return {
    ip: getClientIp(h.get("x-forwarded-for")),
    userAgent: h.get("user-agent")?.slice(0, 256) || undefined,
    deviceToken: await readDeviceToken(),
  };
}

/** Sets the cookies and leaves for `next` or the person's own start page. Never returns. */
async function enter(signedIn: SignedIn, next: string | null): Promise<never> {
  await setSignInCookies(signedIn);
  redirect(next ?? (signedIn.user.role === "ADMIN" ? "/admin" : (await getPublicSite()) === "live" ? "/portal" : "/dashboard"));
}

export async function registerAction(form: FormData): Promise<ActionResult> {
  const parsed = registerForm.safeParse(fields(form, ["name", "email", "password", "confirmPassword"]));
  if (!parsed.success) return { ok: false, error: "auth.invalidInput" };
  const { name, email, password, confirmPassword } = parsed.data;
  if (confirmPassword !== null && password !== confirmPassword) return { ok: false, error: "auth.passwordMismatch" };
  let signedIn: SignedIn | null;
  try {
    ({ signedIn } = await registerUser({ name, email, password, ...(await signInMeta()) }));
  } catch (e) {
    logIfUnexpected("registerAction", e);
    return { ok: false, error: authErrorKey(e) };
  }
  // No session means a verification mail is on its way: the form says so.
  if (!signedIn) return { ok: true };
  // enter() redirects by throwing, so it stays outside the try/catch above.
  return enter(signedIn, safeNextPath(form.get("next")));
}

export async function loginAction(form: FormData): Promise<ActionResult> {
  const parsed = loginForm.safeParse(fields(form, ["email", "password"]));
  if (!parsed.success) return { ok: false, error: "auth.invalidCredentials" };
  const next = safeNextPath(form.get("next"));

  let result: Awaited<ReturnType<typeof login>>;
  try {
    result = await login({ ...parsed.data, ...(await signInMeta()) });
  } catch (e) {
    logIfUnexpected("loginAction", e);
    return { ok: false, error: authErrorKey(e) };
  }
  if ("challengeToken" in result) {
    await setChallengeCookie(result.challengeToken, CHALLENGE_TTL_SEC);
    redirect(next ? `/login/verify?next=${encodeURIComponent(next)}` : "/login/verify");
  }
  // enter() redirects by throwing, so it stays outside the try/catch above.
  return enter(result, next);
}

/** The second step of a login (/login/verify): the code from the app, or a recovery code. */
export async function verifyLoginAction(form: FormData): Promise<ActionResult> {
  const parsed = codeForm.safeParse(fields(form, ["code"]));
  if (!parsed.success) return { ok: false, error: "security.error.wrongCode" };
  const token = await readChallengeToken();
  if (!token) return { ok: false, error: "security.error.expired" };
  let signedIn: SignedIn;
  try {
    signedIn = await finishLogin(token, parsed.data.code, await signInMeta());
  } catch (e) {
    logIfUnexpected("verifyLoginAction", e);
    return { ok: false, error: authErrorKey(e) };
  }
  return enter(signedIn, safeNextPath(form.get("next")));
}

/** Must be invoked from a POST form (server action); never wire it to a GET link. */
export async function logoutAction(): Promise<void> {
  const token = await readSessionToken();
  const challenge = await readChallengeToken();
  try {
    if (token) await destroySession(token);
    if (challenge) await dropChallenge(challenge);
  } catch (e) {
    logIfUnexpected("logoutAction", e);
  }
  await clearSessionCookie();
  await clearChallengeCookie();
  redirect("/");
}

export async function forgotPasswordAction(form: FormData): Promise<ActionResult> {
  const parsed = forgotForm.safeParse(fields(form, ["email"]));
  if (!parsed.success) return { ok: false, error: "auth.invalidInput" };
  try {
    await requestPasswordReset(parsed.data.email, defaultAuthDeps(), await clientIp());
  } catch (e) {
    // Mail switched off is true for every address, so saying so gives nothing away.
    if (e instanceof AuthError && e.code === "MAIL_UNAVAILABLE") return { ok: false, error: authErrorKey(e) };
    // Otherwise the same answer whether or not the account exists or the mail went out.
    logIfUnexpected("forgotPasswordAction", e);
  }
  return { ok: true };
}

export async function resetPasswordAction(form: FormData): Promise<ActionResult> {
  const parsed = resetForm.safeParse(fields(form, ["token", "password", "confirmPassword"]));
  if (!parsed.success) return { ok: false, error: "auth.invalidInput" };
  const { token, password, confirmPassword } = parsed.data;
  if (password !== confirmPassword) return { ok: false, error: "auth.passwordMismatch" };
  try {
    await resetPassword(token, password, defaultAuthDeps(), await clientIp());
  } catch (e) {
    logIfUnexpected("resetPasswordAction", e);
    return { ok: false, error: authErrorKey(e) };
  }
  redirect("/login?reset=1");
}

/**
 * Confirms an email address. Invoked by a button (POST) on /verify-email so that mail scanners
 * and link prefetchers that merely GET the emailed link cannot burn the single-use token.
 */
export async function verifyEmailAction(form: FormData): Promise<void> {
  const parsed = tokenForm.safeParse(fields(form, ["token"]));
  let ok = false;
  if (parsed.success) {
    try {
      await verifyEmail(parsed.data.token);
      ok = true;
    } catch (e) {
      logIfUnexpected("verifyEmailAction", e);
    }
  }
  redirect(ok ? "/login?verified=1" : "/verify-email?error=1");
}

const LANG_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

export async function setLanguageAction(lang: Lang): Promise<void> {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, {
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: LANG_COOKIE_MAX_AGE,
  });
  revalidatePath("/", "layout");
}
