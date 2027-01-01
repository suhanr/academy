import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

// Asked at run time: the address of the site is not known while the image is built.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    // Pages that may be read but not listed (previews, certificates) say so themselves with noindex.
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/dashboard", "/portal", "/learn", "/certificate", "/api/"] },
    sitemap: new URL("/sitemap.xml", env.APP_URL).href,
  };
}
