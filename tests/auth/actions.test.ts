import { beforeEach, describe, expect, it, vi } from "vitest";

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`NEXT_REDIRECT:${url}`);
  }
}

const cookieStore = { get: vi.fn(), set: vi.fn(), delete: vi.fn() };
const headerStore = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => cookieStore,
  headers: async () => ({ get: (k: string) => headerStore.get(k.toLowerCase()) ?? null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string): never => {
    throw new RedirectSignal(url);
  },
}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));

vi.mock("@/server/auth/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth/service")>()),
  registerUser: vi.fn(),
  login: vi.fn(),
  finishLogin: vi.fn(),
  verifyEmail: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));
vi.mock("@/server/auth/two-step", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth/two-step")>()),
  dropChallenge: vi.fn(),
}));
vi.mock("@/server/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth/session")>()),
  destroySession: vi.fn(),
}));

import type { AuthErrorCode } from "@/server/auth/errors";
import { AuthError } from "@/server/auth/errors";
import * as service from "@/server/auth/service";
import * as session from "@/server/auth/session";
import * as twoStep from "@/server/auth/two-step";
import { authErrorKey } from "@/server/auth/error-key";
import {
  forgotPasswordAction,
  loginAction,
  logoutAction,
  registerAction,
  resetPasswordAction,
  setLanguageAction,
  verifyEmailAction,
  verifyLoginAction,
} from "@/server/auth/actions";

const register = vi.mocked(service.registerUser);
const login = vi.mocked(service.login);
const verify = vi.mocked(service.verifyEmail);
const forgot = vi.mocked(service.requestPasswordReset);
const reset = vi.mocked(service.resetPassword);
const finish = vi.mocked(service.finishLogin);
const destroy = vi.mocked(session.destroySession);
const dropChallenge = vi.mocked(twoStep.dropChallenge);

const student = { id: "u1", name: "S", email: "s@example.com", role: "STUDENT" as const };
const admin = { ...student, id: "u2", role: "ADMIN" as const };
const entered = (user: typeof student | typeof admin) => ({ sessionToken: "tok", deviceToken: "dev", user });
const secretCookie = expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" });
const withCookies = (values: Record<string, string>) => cookieStore.get.mockImplementation((name: string) => (name in values ? { value: values[name] } : undefined));

function fd(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

async function redirectOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof RedirectSignal) return e.url;
    throw e;
  }
  throw new Error("expected a redirect");
}

beforeEach(() => {
  vi.clearAllMocks();
  headerStore.clear();
  cookieStore.get.mockReturnValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

const codeToKey: Record<AuthErrorCode, string> = {
  INVALID_INPUT: "auth.invalidInput",
  EMAIL_TAKEN: "auth.emailTaken",
  WEAK_PASSWORD: "auth.weakPassword",
  INVALID_TOKEN: "auth.invalidToken",
  INVALID_CREDENTIALS: "auth.invalidCredentials",
  EMAIL_NOT_VERIFIED: "auth.emailNotVerified",
  RATE_LIMITED: "auth.tooManyAttempts",
  MAIL_UNAVAILABLE: "auth.mailUnavailable",
  WRONG_PASSWORD: "security.error.wrongPassword",
  WRONG_CODE: "security.error.wrongCode",
  CHALLENGE_EXPIRED: "security.error.expired",
};

describe("authErrorKey", () => {
  it.each(Object.entries(codeToKey))("maps %s to %s", (code, key) => {
    expect(authErrorKey(new AuthError(code as AuthErrorCode))).toBe(key);
  });

  it("maps unknown errors to the generic message without leaking details", () => {
    expect(authErrorKey(new Error("connect ECONNREFUSED 10.0.0.5:5432"))).toBe("error.generic");
    expect(authErrorKey("boom")).toBe("error.generic");
    expect(authErrorKey(undefined)).toBe("error.generic");
  });
});

describe("registerAction", () => {
  const good = { name: "Alice", email: "alice@example.com", password: "password123", confirmPassword: "password123" };

  it("mail on: registers, says a mail is on its way and signs nobody in", async () => {
    register.mockResolvedValue({ userId: "u1", signedIn: null });
    expect(await registerAction(fd({ ...good, next: "/courses/x" }))).toEqual({ ok: true });
    expect(register).toHaveBeenCalledWith({ name: "Alice", email: "alice@example.com", password: "password123", ip: "unknown" });
    expect(cookieStore.set).not.toHaveBeenCalled();
  });

  it("mail off: sets the cookies and goes to the dashboard or the safe next page", async () => {
    register.mockResolvedValue({ userId: "u1", signedIn: entered(student) });
    expect(await redirectOf(registerAction(fd(good)))).toBe("/dashboard");
    expect(cookieStore.set).toHaveBeenCalledWith("academy_session", "tok", secretCookie);
    expect(cookieStore.set).toHaveBeenCalledWith("academy_device", "dev", secretCookie);
    expect(await redirectOf(registerAction(fd({ ...good, next: "/courses/x" })))).toBe("/courses/x");
    expect(await redirectOf(registerAction(fd({ ...good, next: "https://evil.example/x" })))).toBe("/dashboard");
  });

  it("does not need the password twice, but a second one must match", async () => {
    register.mockResolvedValue({ userId: "u1", signedIn: null });
    const { name, email, password } = good;
    expect(await registerAction(fd({ name, email, password }))).toEqual({ ok: true });
    expect(await registerAction(fd({ name, email, password, confirmPassword: "" }))).toEqual({ ok: false, error: "auth.passwordMismatch" });
  });

  it("passes the client IP (last x-forwarded-for entry) to the service", async () => {
    register.mockResolvedValue({ userId: "u1", signedIn: null });
    headerStore.set("x-forwarded-for", "6.6.6.6, 203.0.113.9:1234");
    await registerAction(fd(good));
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ ip: "203.0.113.9" }));
  });

  it("logs only the first line of an unexpected error's message", async () => {
    register.mockRejectedValue(new Error("Invalid prisma invocation\n  data: { passwordHash: 'SECRET-HASH' }"));
    expect(await registerAction(fd(good))).toEqual({ ok: false, error: "error.generic" });
    const logged = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(logged).toContain("Invalid prisma invocation");
    expect(logged).not.toContain("SECRET-HASH");
  });

  it.each(Object.entries(codeToKey))("maps service error %s to %s", async (code, key) => {
    register.mockRejectedValue(new AuthError(code as AuthErrorCode));
    expect(await registerAction(fd(good))).toEqual({ ok: false, error: key });
  });

  it("maps unexpected errors (e.g. mail failure) to the generic message", async () => {
    register.mockRejectedValue(new Error("SMTP exploded with secret details"));
    expect(await registerAction(fd(good))).toEqual({ ok: false, error: "error.generic" });
  });

  it("rejects mismatched confirmation, missing and over-long fields before calling the service", async () => {
    expect(await registerAction(fd({ ...good, confirmPassword: "different-1" }))).toEqual({
      ok: false,
      error: "auth.passwordMismatch",
    });
    expect(await registerAction(fd({ ...good, name: "" }))).toMatchObject({ ok: false });
    expect(await registerAction(fd({ ...good, name: "n".repeat(101) }))).toMatchObject({ ok: false });
    expect(await registerAction(fd({ ...good, email: "a".repeat(250) + "@x.io" }))).toMatchObject({ ok: false });
    expect(await registerAction(fd({ name: "A", email: "a@example.com" }))).toMatchObject({ ok: false });
    expect(register).not.toHaveBeenCalled();
  });
});

describe("loginAction", () => {
  it("sets the session and device cookies and sends students to /dashboard", async () => {
    login.mockResolvedValue(entered(student));
    withCookies({ academy_device: "known-browser" });
    headerStore.set("x-forwarded-for", "6.6.6.6, 203.0.113.9:1234");
    headerStore.set("user-agent", "UA/1");
    const url = await redirectOf(loginAction(fd({ email: "s@example.com", password: "password123" })));
    expect(url).toBe("/dashboard");
    expect(login).toHaveBeenCalledWith({
      email: "s@example.com",
      password: "password123",
      ip: "203.0.113.9",
      userAgent: "UA/1",
      deviceToken: "known-browser",
    });
    expect(cookieStore.set).toHaveBeenCalledWith("academy_session", "tok", secretCookie);
    expect(cookieStore.set).toHaveBeenCalledWith("academy_device", "dev", secretCookie);
    expect(cookieStore.delete).toHaveBeenCalledWith("academy_login_step");
  });

  it("asks for the code first when two-step login is on: no session yet", async () => {
    login.mockResolvedValue({ challengeToken: "step" });
    const form = { email: "a@example.com", password: "password123" };
    expect(await redirectOf(loginAction(fd(form)))).toBe("/login/verify");
    expect(await redirectOf(loginAction(fd({ ...form, next: "/admin/orders?status=PENDING" })))).toBe("/login/verify?next=%2Fadmin%2Forders%3Fstatus%3DPENDING");
    expect(await redirectOf(loginAction(fd({ ...form, next: "//evil.example" })))).toBe("/login/verify");
    expect(cookieStore.set.mock.calls.map((c) => c[0])).toEqual(["academy_login_step", "academy_login_step", "academy_login_step"]);
    expect(cookieStore.set).toHaveBeenCalledWith("academy_login_step", "step", expect.objectContaining({ httpOnly: true, sameSite: "lax", maxAge: 600 }));
  });

  it("sends admins to /admin", async () => {
    login.mockResolvedValue(entered(admin));
    expect(await redirectOf(loginAction(fd({ email: "a@example.com", password: "password123" })))).toBe("/admin");
  });

  it("honors a safe next path and ignores an unsafe one", async () => {
    login.mockResolvedValue(entered(student));
    expect(
      await redirectOf(loginAction(fd({ email: "s@example.com", password: "password123", next: "/courses/x" }))),
    ).toBe("/courses/x");
    expect(
      await redirectOf(loginAction(fd({ email: "s@example.com", password: "password123", next: "//evil.example" }))),
    ).toBe("/dashboard");
  });

  it("falls back to ip 'unknown' without the header", async () => {
    login.mockResolvedValue(entered(student));
    await redirectOf(loginAction(fd({ email: "s@example.com", password: "password123" })));
    expect(login).toHaveBeenCalledWith(expect.objectContaining({ ip: "unknown" }));
  });

  it.each(Object.entries(codeToKey))("maps service error %s to %s", async (code, key) => {
    login.mockRejectedValue(new AuthError(code as AuthErrorCode));
    expect(await loginAction(fd({ email: "s@example.com", password: "password123" }))).toEqual({
      ok: false,
      error: key,
    });
    expect(cookieStore.set).not.toHaveBeenCalled();
  });

  it("maps unexpected errors to the generic message", async () => {
    login.mockRejectedValue(new Error("db down"));
    expect(await loginAction(fd({ email: "s@example.com", password: "password123" }))).toEqual({
      ok: false,
      error: "error.generic",
    });
  });

  it("rejects over-long or missing fields with the generic credentials error, without calling login", async () => {
    const bad = { ok: false, error: "auth.invalidCredentials" };
    expect(await loginAction(fd({ email: "a".repeat(255), password: "x" }))).toEqual(bad);
    expect(await loginAction(fd({ email: "a@example.com", password: "p".repeat(1025) }))).toEqual(bad);
    expect(await loginAction(fd({ email: "a@example.com" }))).toEqual(bad);
    expect(login).not.toHaveBeenCalled();
  });
});

describe("verifyLoginAction", () => {
  it("finishes the login: session in, half-done step out, on to the admin or the safe next page", async () => {
    withCookies({ academy_login_step: "step", academy_device: "known-browser" });
    finish.mockResolvedValue(entered(admin));
    expect(await redirectOf(verifyLoginAction(fd({ code: "123456" })))).toBe("/admin");
    expect(finish).toHaveBeenCalledWith("step", "123456", { ip: "unknown", userAgent: undefined, deviceToken: "known-browser" });
    expect(cookieStore.set).toHaveBeenCalledWith("academy_session", "tok", secretCookie);
    expect(cookieStore.delete).toHaveBeenCalledWith("academy_login_step");
    expect(await redirectOf(verifyLoginAction(fd({ code: "123456", next: "/admin/orders" })))).toBe("/admin/orders");
    expect(await redirectOf(verifyLoginAction(fd({ code: "123456", next: "/\\evil.example" })))).toBe("/admin");
  });

  it.each(["WRONG_CODE", "CHALLENGE_EXPIRED", "RATE_LIMITED"] as const)("reports %s and sets no cookie", async (code) => {
    withCookies({ academy_login_step: "step" });
    finish.mockRejectedValue(new AuthError(code));
    expect(await verifyLoginAction(fd({ code: "123456" }))).toEqual({ ok: false, error: codeToKey[code] });
    expect(cookieStore.set).not.toHaveBeenCalled();
  });

  it("without an open login, or with nonsense, never reaches the service", async () => {
    expect(await verifyLoginAction(fd({ code: "123456" }))).toEqual({ ok: false, error: "security.error.expired" });
    withCookies({ academy_login_step: "step" });
    expect(await verifyLoginAction(fd({}))).toEqual({ ok: false, error: "security.error.wrongCode" });
    expect(await verifyLoginAction(fd({ code: "1".repeat(65) }))).toEqual({ ok: false, error: "security.error.wrongCode" });
    expect(finish).not.toHaveBeenCalled();
  });
});

describe("logoutAction", () => {
  it("destroys the session, clears the cookie and redirects home", async () => {
    withCookies({ academy_session: "tok" });
    expect(await redirectOf(logoutAction())).toBe("/");
    expect(destroy).toHaveBeenCalledWith("tok");
    expect(dropChallenge).not.toHaveBeenCalled();
    expect(cookieStore.delete).toHaveBeenCalledWith("academy_session");
  });

  it("also ends a login that still waits for its code", async () => {
    withCookies({ academy_login_step: "step" });
    expect(await redirectOf(logoutAction())).toBe("/");
    expect(dropChallenge).toHaveBeenCalledWith("step");
    expect(cookieStore.delete).toHaveBeenCalledWith("academy_login_step");
  });

  it("still clears the cookie and redirects when there is no session or the DB fails", async () => {
    expect(await redirectOf(logoutAction())).toBe("/");
    expect(destroy).not.toHaveBeenCalled();
    cookieStore.get.mockReturnValue({ value: "tok" });
    destroy.mockRejectedValue(new Error("db down"));
    expect(await redirectOf(logoutAction())).toBe("/");
    expect(cookieStore.delete.mock.calls.filter((c) => c[0] === "academy_session")).toHaveLength(2);
  });
});

describe("forgotPasswordAction", () => {
  it("always answers ok for a well-formed email, whatever the service does", async () => {
    forgot.mockResolvedValue(undefined);
    expect(await forgotPasswordAction(fd({ email: "ghost@example.com" }))).toEqual({ ok: true });
    forgot.mockRejectedValue(new Error("db down"));
    expect(await forgotPasswordAction(fd({ email: "ghost@example.com" }))).toEqual({ ok: true });
    forgot.mockRejectedValue(new AuthError("RATE_LIMITED"));
    expect(await forgotPasswordAction(fd({ email: "ghost@example.com" }))).toEqual({ ok: true });
  });

  it("says openly that no mail can go out while mail is switched off", async () => {
    forgot.mockRejectedValue(new AuthError("MAIL_UNAVAILABLE"));
    expect(await forgotPasswordAction(fd({ email: "ghost@example.com" }))).toEqual({ ok: false, error: "auth.mailUnavailable" });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("passes the client IP to the service", async () => {
    forgot.mockResolvedValue(undefined);
    headerStore.set("x-forwarded-for", "203.0.113.9");
    await forgotPasswordAction(fd({ email: "ghost@example.com" }));
    expect(forgot).toHaveBeenCalledWith("ghost@example.com", expect.anything(), "203.0.113.9");
  });

  it("rejects malformed input", async () => {
    expect(await forgotPasswordAction(fd({}))).toEqual({ ok: false, error: "auth.invalidInput" });
    expect(await forgotPasswordAction(fd({ email: "a".repeat(300) }))).toEqual({ ok: false, error: "auth.invalidInput" });
    expect(forgot).not.toHaveBeenCalled();
  });
});

describe("resetPasswordAction", () => {
  const good = { token: "abc", password: "password123", confirmPassword: "password123" };

  it("redirects to the login page on success", async () => {
    reset.mockResolvedValue(undefined);
    expect(await redirectOf(resetPasswordAction(fd(good)))).toBe("/login?reset=1");
    headerStore.set("x-forwarded-for", "203.0.113.9");
    await redirectOf(resetPasswordAction(fd(good)));
    expect(reset).toHaveBeenLastCalledWith("abc", "password123", expect.anything(), "203.0.113.9");
  });

  it.each(Object.entries(codeToKey))("maps service error %s to %s", async (code, key) => {
    reset.mockRejectedValue(new AuthError(code as AuthErrorCode));
    expect(await resetPasswordAction(fd(good))).toEqual({ ok: false, error: key });
  });

  it("rejects mismatch and bad fields without calling the service", async () => {
    expect(await resetPasswordAction(fd({ ...good, confirmPassword: "other-pass-1" }))).toEqual({
      ok: false,
      error: "auth.passwordMismatch",
    });
    expect(await resetPasswordAction(fd({ ...good, token: "" }))).toMatchObject({ ok: false });
    expect(await resetPasswordAction(fd({ ...good, token: "t".repeat(300) }))).toMatchObject({ ok: false });
    expect(reset).not.toHaveBeenCalled();
  });

  it("maps unexpected errors to the generic message", async () => {
    reset.mockRejectedValue(new Error("db down"));
    expect(await resetPasswordAction(fd(good))).toEqual({ ok: false, error: "error.generic" });
  });
});

describe("verifyEmailAction", () => {
  it("redirects to login on success and to the failure view otherwise", async () => {
    verify.mockResolvedValue(undefined);
    expect(await redirectOf(verifyEmailAction(fd({ token: "abc" })))).toBe("/login?verified=1");
    verify.mockRejectedValue(new AuthError("INVALID_TOKEN"));
    expect(await redirectOf(verifyEmailAction(fd({ token: "abc" })))).toBe("/verify-email?error=1");
    verify.mockRejectedValue(new Error("db down"));
    expect(await redirectOf(verifyEmailAction(fd({ token: "abc" })))).toBe("/verify-email?error=1");
    expect(await redirectOf(verifyEmailAction(fd({})))).toBe("/verify-email?error=1");
  });
});

describe("setLanguageAction", () => {
  it("sets the language cookie for valid languages and revalidates", async () => {
    await setLanguageAction("en");
    expect(cookieStore.set).toHaveBeenCalledWith(
      "academy_lang",
      "en",
      expect.objectContaining({ path: "/", sameSite: "lax" }),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("ignores invalid values", async () => {
    await setLanguageAction("fr" as never);
    expect(cookieStore.set).not.toHaveBeenCalled();
  });
});
