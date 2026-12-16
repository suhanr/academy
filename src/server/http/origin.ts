import { env } from "@/lib/env";

/**
 * CSRF guard for cookie-authenticated route handlers (server actions already get one from Next).
 * Browsers always send `Origin` on cross-site and on same-site POST/PUT/DELETE; a request that
 * names another origin, or that the browser marks cross-site, is refused.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin !== null) return origin === new URL(env.APP_URL).origin;
  const site = request.headers.get("sec-fetch-site");
  return site === null || site === "same-origin" || site === "none";
}
