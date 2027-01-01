import { env } from "@/lib/env";
import { getCurrentUser } from "@/server/auth/guards";
import { ClassError } from "@/server/classes/errors";
import { joinClass } from "@/server/classes/student";

export const dynamic = "force-dynamic";

// 303, and never from a cache: the link behind it is only for who may use it now.
const go = (to: string) => new Response(null, { status: 303, headers: { Location: new URL(to, env.APP_URL).href, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });

/** The button "enter the class": marks the student present and leads to the Meet link, which is shown nowhere. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return go("/login?next=/portal");
  if (id.length > 64) return go("/portal");
  try {
    const result = await joinClass(user, id);
    if ("url" in result) return go(result.url);
    return go(user.role === "ADMIN" ? `/admin/classes/${encodeURIComponent(id)}?door=${result.refused}` : `/portal/class/${encodeURIComponent(id)}?door=${result.refused}`);
  } catch (e) {
    if (e instanceof ClassError) return go("/portal");
    throw e;
  }
}
