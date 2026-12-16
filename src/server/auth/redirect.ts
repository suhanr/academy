const MAX_PATH_LENGTH = 2048;
// Control characters (tab, newline, ...) are stripped by browsers, so "/\t/host" would
// turn into the protocol-relative "//host".
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Returns `raw` only when it is a same-site relative path ("/courses/x?y=1"); otherwise null.
 * Rejects absolute URLs, protocol-relative ("//host") and backslash ("/\host") forms.
 */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_PATH_LENGTH) return null;
  if (raw[0] !== "/" || raw[1] === "/" || raw[1] === "\\") return null;
  if (CONTROL_CHARS.test(raw)) return null;
  try {
    // Belt and braces: resolving against a dummy origin must stay on that origin.
    const base = "http://same-site.invalid";
    if (new URL(raw, base).origin !== base) return null;
  } catch {
    return null;
  }
  return raw;
}
