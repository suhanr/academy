"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isLang, LANG_COOKIE, type Lang } from "@/lib/i18n";
import type { ActionResult } from "./action-result";
import { getClientIp } from "./client-ip";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "./cookies";
import { authErrorKey } from "./error-key";
import { safeNextPath } from "./redirect";
import { login, registerUser, requestPasswordReset, resetPassword, verifyEmail } from "./service";
import { destroySession } from "./session";

// Hard caps applied before anything reaches bcrypt or the database.
const emailField = z.string().max(254);
const passwordField = z.string().max(1024);

const registerForm = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailField,
  password: passwordField,
  confirmPassword: passwordField,
});
const loginForm = z.object({ email: emailField, password: passwordField });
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

/** Logs only the error's message: never stacks, tokens or form values. */
function logUnexpected(action: string, e: unknown): void {
  if (e instanceof Error && e.name === "AuthError") return;
  console.error(`${action}: unexpected error:`, e instanceof Error ? e.message : "unknown error");
}

export async function registerAction(form: FormData): Promise<ActionResult> {
  const parsed = registerForm.safeParse(fields(form, ["name", "email", "password", "confirmPassword"]));
  if (!parsed.success) return { ok: false, error: "auth.invalidInput" };
  const { name, email, password, confirmPassword } = parsed.data;
  if (password !== confirmPassword) return { ok: false, error: "auth.passwordMismatch" };
  try {
    await registerUser({ name, email, password });
    return { ok: true };
  } catch (e) {
    logUnexpected("registerAction", e);
    return { ok: false, error: authErrorKey(e) };
  }
}

export async function loginAction(form: FormData): Promise<ActionResult> {
  const parsed = loginForm.safeParse(fields(form, ["email", "password"]));
  if (!parsed.success) return { ok: false, error: "auth.invalidCredentials" };
  const next = safeNextPath(form.get("next"));

  const h = await headers();
  const ip = getClientIp(h.get("x-forwarded-for"));
  const userAgent = h.get("user-agent")?.slice(0, 256) || undefined;

  let result: Awaited<ReturnType<typeof login>>;
  try {
    result = await login({ ...parsed.data, ip, userAgent });
  } catch (e) {
    logUnexpected("loginAction", e);
    return { ok: false, error: authErrorKey(e) };
  }
  await setSessionCookie(result.sessionToken);
  // redirect() throws, so it stays outside the try/catch above.
  redirect(next ?? (result.user.role === "ADMIN" ? "/admin" : "/dashboard"));
}

/** Must be invoked from a POST form (server action); never wire it to a GET link. */
export async function logoutAction(): Promise<void> {
  const token = await readSessionToken();
  if (token) {
    try {
      await destroySession(token);
    } catch (e) {
      logUnexpected("logoutAction", e);
    }
  }
  await clearSessionCookie();
  redirect("/");
}

export async function forgotPasswordAction(form: FormData): Promise<ActionResult> {
  const parsed = forgotForm.safeParse(fields(form, ["email"]));
  if (!parsed.success) return { ok: false, error: "auth.invalidInput" };
  try {
    await requestPasswordReset(parsed.data.email);
  } catch (e) {
    // Same answer whether or not the account exists or the mail went out.
    logUnexpected("forgotPasswordAction", e);
  }
  return { ok: true };
}

export async function resetPasswordAction(form: FormData): Promise<ActionResult> {
  const parsed = resetForm.safeParse(fields(form, ["token", "password", "confirmPassword"]));
  if (!parsed.success) return { ok: false, error: "auth.invalidInput" };
  const { token, password, confirmPassword } = parsed.data;
  if (password !== confirmPassword) return { ok: false, error: "auth.passwordMismatch" };
  try {
    await resetPassword(token, password);
  } catch (e) {
    logUnexpected("resetPasswordAction", e);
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
      logUnexpected("verifyEmailAction", e);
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
