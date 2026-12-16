import { notFound, redirect } from "next/navigation";
import { ForbiddenError, getCurrentUser, requireAdmin } from "@/server/auth/guards";
import type { SessionUser } from "@/server/auth/session";

/**
 * For the admin layout AND every admin page: Next does not re-run a layout when
 * the user navigates between pages inside it, so each page checks again before
 * it reads any data. Anonymous visitors go to /login; signed-in non-admins get a
 * 404 so the admin area is not revealed. (Server actions enforce the role
 * themselves; none of this is their security boundary.)
 */
export async function requireAdminPage(): Promise<SessionUser> {
  try {
    return await requireAdmin();
  } catch (e) {
    if (!(e instanceof ForbiddenError)) throw e;
  }
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  notFound();
}
