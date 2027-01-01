import type { Metadata } from "next";
import { getLang } from "@/lib/i18n";
import { getSite } from "@/server/site/mode";
import { pageMeta } from "./page-meta";

/** pageMeta for a page both sites may have: the name and the share picture are those of the site being shown. */
export async function sitePageMeta(input: Omit<Parameters<typeof pageMeta>[0], "lang" | "site">): Promise<Metadata> {
  return pageMeta({ ...input, lang: await getLang(), site: await getSite() });
}
