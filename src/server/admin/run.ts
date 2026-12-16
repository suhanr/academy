import type { MessageKey } from "@/lib/i18n/en";
import { ForbiddenError } from "@/server/auth/guards";
import { adminErrorKey, isExpectedAdminError } from "./error-key";

/** Logs only the error's name and the first line of its message: never stacks, SQL or form values. */
function logUnexpected(action: string, e: unknown): void {
  if (e instanceof Error) {
    const firstLine = e.message.trim().split("\n")[0]?.slice(0, 200) ?? "";
    console.error(`${action}: unexpected error: ${e.name}: ${firstLine}`);
  } else {
    console.error(`${action}: unexpected error: non-Error value thrown`);
  }
}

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
