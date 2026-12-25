import type { Metadata } from "next";
import type { Lang } from "@/lib/i18n";
import { env } from "@/lib/env";

export const SITE_NAME = "Shikhi.AI";
/** src/app/opengraph-image.jpg, a drawn picture: the kind Next can generate does not shape Bangla. */
const SHARE_IMAGE = { url: "/opengraph-image.jpg", width: 1200, height: 630, alt: "Shikhi.AI: আগে কমন সেন্স, তারপর এআই" };

/** Title, description, canonical address and share card of one public page. */
export function pageMeta({
  title,
  description,
  path,
  lang,
  image,
  absoluteTitle = false,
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
}): Metadata {
  const shareTitle = absoluteTitle ? title : `${title} · ${SITE_NAME}`;
  return {
    metadataBase: new URL(env.APP_URL),
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: shareTitle,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: lang === "bn" ? "bn_BD" : "en_US",
      type: "website",
      images: [image?.startsWith("/media/") ? { url: image, alt: title } : SHARE_IMAGE],
    },
    twitter: { card: "summary_large_image", title: shareTitle, description },
  };
}

/** Structured data for a <script>: "<" is escaped so no course text can close the tag. */
export function jsonLd(data: Record<string, unknown>): string {
  return JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
}
