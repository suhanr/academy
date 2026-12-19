/**
 * Content-Security-Policy for every page response. `strict-dynamic` lets the nonce-carrying Next
 * bootstrap scripts load their chunks; everything else is same-origin only. Inline styles stay
 * allowed (React style attributes); scripts never are. `blob:` in media-src and worker-src is what
 * hls.js needs (MediaSource object URLs and its transmux worker); the stream itself is same-origin.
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
    "media-src 'self' blob:",
    // The hero video: YouTube in its privacy-enhanced mode, nothing else may be framed. Its player API script is added
    // from our own nonce-carrying code, which `strict-dynamic` above allows.
    "frame-src https://www.youtube-nocookie.com",
    "worker-src 'self' blob:",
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
