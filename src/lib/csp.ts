/**
 * Content-Security-Policy for every page response. `strict-dynamic` lets the nonce-carrying Next
 * bootstrap scripts load their chunks; everything else is same-origin only. Inline styles stay
 * allowed (React style attributes); scripts never are. A later video plan extends `media-src` and
 * adds `worker-src`.
 */
export function buildCsp(nonce: string, isDev: boolean): string {
  const scriptSrc = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"];
  // Next's dev tooling (React debug stacks) needs eval; production never does.
  if (isDev) scriptSrc.push("'unsafe-eval'");
  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/** A fresh unguessable nonce per request (base64 of a random UUID, as the Next docs do). */
export function generateNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}
