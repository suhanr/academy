import type { MessageKey } from "@/lib/i18n/en";
import { ForbiddenError } from "@/server/auth/guards";
import { logUnexpected } from "@/server/log";
import { adminErrorKey, isExpectedAdminError } from "./error-key";

/**
 * Runs the body of an admin action (after its `requireAdmin()` guard) and turns
 * failures into `{ ok: false, error }`. ForbiddenError is NEVER converted: it
 * propagates so a refused caller gets a rejection, not a friendly result.
 */
export async function runAdminAction<T>(action: string, body: () => Promise<T>): Promise<T | { ok: false; error: MessageKey }> {
  try {
    return await body();
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    if (!isExpectedAdminError(e)) logUnexpected(action, e);
    return { ok: false, error: adminErrorKey(e) };
  }
}
