import type { Metadata } from "next";
import type { Lang } from "@/lib/i18n";
import { env } from "@/lib/env";
import { SITE_NAMES, type Site } from "@/lib/site";
import liveShare from "./live-og.jpg";

export const SITE_NAME = SITE_NAMES.full.en;
/** src/app/opengraph-image.jpg, a drawn picture: the kind Next can generate does not shape Bangla. */
const SHARE_IMAGE: Record<Site, { url: string; width: number; height: number; alt: string }> = {
  full: { url: "/opengraph-image.jpg", width: 1200, height: 630, alt: "Shikhi.AI: আগে কমন সেন্স, তারপর এআই" },
  live: { url: liveShare.src, width: 1200, height: 630, alt: "এআই একাডেমি: এআইয়ের সাথে চিন্তা করতে শিখুন" },
};

/** Title, description, canonical address and share card of one public page. */
export function pageMeta({
  title,
  description,
  path,
  lang,
  image,
  absoluteTitle = false,
  site = "full",
}: {
  title: string;
  description: string;
  /** Site path of the page, already encoded. */
  path: string;
  lang: Lang;
  /** Site path of a picture of its own (a course thumbnail); anything else gets the site's share image. */
  image?: string | null;
  /** The title already names the site. */
  absoluteTitle?: boolean;
  /** Which of the two sites the page is shown on. */
  site?: Site;
}): Metadata {
  const name = SITE_NAMES[site][lang];
  const shareTitle = absoluteTitle ? title : `${title} · ${name}`;
  return {
    metadataBase: new URL(env.APP_URL),
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: shareTitle,
      description,
      url: path,
      siteName: name,
      locale: lang === "bn" ? "bn_BD" : "en_US",
      type: "website",
      images: [image?.startsWith("/media/") ? { url: image, alt: title } : SHARE_IMAGE[site]],
    },
    twitter: { card: "summary_large_image", title: shareTitle, description },
  };
}

/** Structured data for a <script>: "<" is escaped so no course text can close the tag. */
export function jsonLd(data: Record<string, unknown>): string {
  return JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
}
