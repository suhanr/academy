import type { Lang } from "@/lib/i18n";

/** One code base, two sites: the video academy, and the live classes. See src/server/site/mode.ts. */
export type Site = "full" | "live";

export const SITE_NAMES: Record<Site, Record<Lang, string>> = {
  full: { bn: "Shikhi.AI", en: "Shikhi.AI" },
  live: { bn: "এআই একাডেমি", en: "AI Academy" },
};
