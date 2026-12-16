/**
 * Lowercases, trims, keeps Unicode letters/numbers/marks (so Bangla survives)
 * and turns every other run of characters into a single "-".
 *
 * - Apostrophes (' and ’) are dropped rather than treated as separators, so
 *   "Don't" becomes "dont".
 * - U+200C (ZWNJ) and U+200D (ZWJ) are kept inside words because Bangla
 *   conjuncts such as "র‍্যাগ" need them; a lone one at the start/end or next to
 *   a separator is trimmed together with the dashes.
 *
 * Returns "" when nothing slug-worthy remains (e.g. only emoji): callers must
 * supply their own fallback.
 */
export function slugify(title: string): string {
  return title
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}\p{M}‌‍]+/gu, "-")
    .replace(/[‌‍]+(?=-|$)|(?<=^|-)[‌‍]+/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}
