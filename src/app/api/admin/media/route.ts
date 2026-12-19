import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { listMedia } from "@/server/media/service";

export const dynamic = "force-dynamic";

function json(status: number, data: unknown): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function adminOr403() {
  try {
    return await requireAdmin();
  } catch (e) {
    if (e instanceof ForbiddenError) return null;
    throw e;
  }
}

/** The whole library (optionally filtered with ?q= and ?kind=image|video), newest first. New files arrive through /upload. */
export async function GET(request: Request): Promise<Response> {
  if (!(await adminOr403())) return json(403, { error: "forbidden" });
  const params = new URL(request.url).searchParams;
  const kind = params.get("kind");
  return json(200, { items: await listMedia(params.get("q") ?? "", kind === "video" || kind === "image" ? kind : undefined) });
}
