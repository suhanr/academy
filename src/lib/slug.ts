/**
 * Lowercases, trims, keeps Unicode letters/numbers/marks (so Bangla survives)
 * and turns every other run of characters into a single "-".
 * Returns "" when nothing slug-worthy remains (e.g. only emoji): callers must
 * supply their own fallback.
 */
export function slugify(title: string): string {
  return title
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}
