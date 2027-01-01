import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Lang } from "@/lib/i18n";
import { SITE_NAMES, type Site } from "@/lib/site";
import { getCurrentUser } from "@/server/auth/guards";
import { getSetting } from "@/server/settings/service";

export type { Site } from "@/lib/site";

/** An admin's own look at the other site, before the switch is pressed. Ignored for everyone else. */
export const SITE_COOKIE = "academy_site";

/** What visitors get: Shikhi.AI until the owner presses the switch in /admin/settings. */
export const getPublicSite = cache(async (): Promise<Site> => ((await getSetting("site.mode")) === "live" ? "live" : "full"));

/** The site this request is shown. */
export const getSite = cache(async (): Promise<Site> => {
  // The cookies first: a page that is being built ahead of time stops here, before the database.
  const wanted = (await cookies()).get(SITE_COOKIE)?.value;
  const site = await getPublicSite();
  if ((wanted === "live" || wanted === "full") && wanted !== site && (await getCurrentUser())?.role === "ADMIN") return wanted;
  return site;
});

export async function getBrand(lang: Lang): Promise<string> {
  return SITE_NAMES[await getSite()][lang];
}

/** For pages that belong to one of the two sites: on the other one they lead to `to`. */
export async function onlyOn(site: Site, to: string): Promise<void> {
  if ((await getSite()) !== site) redirect(to);
}
