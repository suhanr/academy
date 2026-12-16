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
  verifyEmail: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));
vi.mock("@/server/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth/session")>()),
  destroySession: vi.fn(),
}));

import type { AuthErrorCode } from "@/server/auth/errors";
import { AuthError } from "@/server/auth/errors";
import * as service from "@/server/auth/service";
import * as session from "@/server/auth/session";
import { authErrorKey } from "@/server/auth/error-key";
import {
  forgotPasswordAction,
  loginAction,
  logoutAction,
  registerAction,
  resetPasswordAction,
  setLanguageAction,
  verifyEmailAction,
} from "@/server/auth/actions";

const register = vi.mocked(service.registerUser);
const login = vi.mocked(service.login);
const verify = vi.mocked(service.verifyEmail);
const forgot = vi.mocked(service.requestPasswordReset);
const reset = vi.mocked(service.resetPassword);
const destroy = vi.mocked(session.destroySession);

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

  it("returns ok and registers on valid input", async () => {
    register.mockResolvedValue({ userId: "u1" });
    expect(await registerAction(fd(good))).toEqual({ ok: true });
    expect(register).toHaveBeenCalledWith({ name: "Alice", email: "alice@example.com", password: "password123", ip: "unknown" });
  });

  it("passes the client IP (last x-forwarded-for entry) to the service", async () => {
    register.mockResolvedValue({ userId: "u1" });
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
  const student = { id: "u1", name: "S", email: "s@example.com", role: "STUDENT" as const };
  const admin = { ...student, id: "u2", role: "ADMIN" as const };

  it("sets the session cookie and sends students to /dashboard", async () => {
    login.mockResolvedValue({ sessionToken: "tok", user: student });
    headerStore.set("x-forwarded-for", "6.6.6.6, 203.0.113.9:1234");
    headerStore.set("user-agent", "UA/1");
    const url = await redirectOf(loginAction(fd({ email: "s@example.com", password: "password123" })));
    expect(url).toBe("/dashboard");
    expect(login).toHaveBeenCalledWith({
      email: "s@example.com",
      password: "password123",
      ip: "203.0.113.9",
      userAgent: "UA/1",
    });
    expect(cookieStore.set).toHaveBeenCalledWith(
      "academy_session",
      "tok",
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" }),
    );
  });

  it("sends admins to /admin", async () => {
    login.mockResolvedValue({ sessionToken: "tok", user: admin });
    expect(await redirectOf(loginAction(fd({ email: "a@example.com", password: "password123" })))).toBe("/admin");
  });

  it("honors a safe next path and ignores an unsafe one", async () => {
    login.mockResolvedValue({ sessionToken: "tok", user: student });
    expect(
      await redirectOf(loginAction(fd({ email: "s@example.com", password: "password123", next: "/courses/x" }))),
    ).toBe("/courses/x");
    expect(
      await redirectOf(loginAction(fd({ email: "s@example.com", password: "password123", next: "//evil.example" }))),
    ).toBe("/dashboard");
  });

  it("falls back to ip 'unknown' without the header", async () => {
    login.mockResolvedValue({ sessionToken: "tok", user: student });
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

describe("logoutAction", () => {
  it("destroys the session, clears the cookie and redirects home", async () => {
    cookieStore.get.mockReturnValue({ value: "tok" });
    expect(await redirectOf(logoutAction())).toBe("/");
    expect(destroy).toHaveBeenCalledWith("tok");
    expect(cookieStore.delete).toHaveBeenCalledWith("academy_session");
  });

  it("still clears the cookie and redirects when there is no session or the DB fails", async () => {
    expect(await redirectOf(logoutAction())).toBe("/");
    expect(destroy).not.toHaveBeenCalled();
    cookieStore.get.mockReturnValue({ value: "tok" });
    destroy.mockRejectedValue(new Error("db down"));
    expect(await redirectOf(logoutAction())).toBe("/");
    expect(cookieStore.delete).toHaveBeenCalledTimes(2);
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
