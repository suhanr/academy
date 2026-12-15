import { redirect } from "next/navigation";
import { readSessionToken } from "./cookies";
import { getSessionUser, type SessionUser } from "./session";

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  return getSessionUser(await readSessionToken());
}

/** Returns the signed-in user, or redirects anonymous visitors to /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Throws ForbiddenError unless the user is an ADMIN. Pure, so it is easy to test. */
export function assertAdmin(user: SessionUser | null): SessionUser {
  if (!user || user.role !== "ADMIN") throw new ForbiddenError();
  return user;
}

/** Use at the top of every admin page, server action and API handler. */
export async function requireAdmin(): Promise<SessionUser> {
  return assertAdmin(await getCurrentUser());
}
