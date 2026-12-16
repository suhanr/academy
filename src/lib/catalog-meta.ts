// Catalog vocabulary shared by the admin form, the public catalog filters and the demo content.
// Labels live in the i18n dictionaries (`category.<key>`, `level.<KEY>`).

export const CATEGORIES = ["tech", "business", "design", "language", "career", "skills"] as const;
export type CategoryKey = (typeof CATEGORIES)[number];

export const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "ALL"] as const;
export type LevelKey = (typeof LEVELS)[number];

/** Number of generated cover artworks (see CourseCover). */
export const COVER_THEMES = 8;

export function isCategory(value: unknown): value is CategoryKey {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

export function isLevel(value: unknown): value is LevelKey {
  return typeof value === "string" && (LEVELS as readonly string[]).includes(value);
}

/** One list item per non-empty line, trimmed, capped. */
export function splitLines(text: string, max = 12): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "")
    .slice(0, max);
}
