import type { LoginResult, SignedIn } from "@/server/auth/service";

/** The result of a login that needed no second step; fails the test otherwise. */
export function signedIn(result: LoginResult): SignedIn {
  if (!("sessionToken" in result)) throw new Error("expected a session, got a second step");
  return result;
}
