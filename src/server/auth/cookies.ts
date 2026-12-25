import { cookies } from "next/headers";
import { SESSION_TTL_DAYS } from "./session";

export const SESSION_COOKIE = "academy_session";
/** Recognises a browser an account has signed in from before; says nothing about being signed in. */
export const DEVICE_COOKIE = "academy_device";
/** Names the open second step of a login (password done, code still missing). */
export const CHALLENGE_COOKIE = "academy_login_step";

const DAY_SEC = 24 * 60 * 60;
// The longest browsers keep a cookie. It is written again at every sign-in.
const DEVICE_MAX_AGE = 400 * DAY_SEC;

async function setSecretCookie(name: string, value: string, maxAge: number): Promise<void> {
  const store = await cookies();
  store.set(name, value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge });
}

/** After a finished sign-in: the new session, the browser's own mark, and no half-done login left. */
export async function setSignInCookies(signedIn: { sessionToken: string; deviceToken: string }): Promise<void> {
  await setSecretCookie(SESSION_COOKIE, signedIn.sessionToken, SESSION_TTL_DAYS * DAY_SEC);
  await setSecretCookie(DEVICE_COOKIE, signedIn.deviceToken, DEVICE_MAX_AGE);
  await clearChallengeCookie();
}

export async function setChallengeCookie(token: string, maxAgeSec: number): Promise<void> {
  await setSecretCookie(CHALLENGE_COOKIE, token, maxAgeSec);
}

export async function clearChallengeCookie(): Promise<void> {
  (await cookies()).delete(CHALLENGE_COOKIE);
}

export async function readChallengeToken(): Promise<string | undefined> {
  return (await cookies()).get(CHALLENGE_COOKIE)?.value;
}

export async function readDeviceToken(): Promise<string | undefined> {
  return (await cookies()).get(DEVICE_COOKIE)?.value;
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function readSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value;
}
