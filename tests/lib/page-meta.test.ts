import { describe, expect, it } from "vitest";
import { env } from "@/lib/env";
import { jsonLd, pageMeta } from "@/lib/page-meta";

const base = { title: "কোর্স", description: "বর্ণনা", path: "/courses/x", lang: "bn" as const };

describe("pageMeta", () => {
  it("gives every page a canonical address and a share card", () => {
    const m = pageMeta(base);
    expect(String(m.metadataBase)).toBe(new URL(env.APP_URL).href);
    expect(m.alternates?.canonical).toBe("/courses/x");
    expect(m.openGraph).toMatchObject({ title: "কোর্স · Shikhi.AI", locale: "bn_BD", url: "/courses/x", images: [{ url: "/opengraph-image.png" }] });
    expect(m.twitter).toMatchObject({ card: "summary_large_image", description: "বর্ণনা" });
  });

  it("uses a course's own picture only when it is served by this site", () => {
    expect(pageMeta({ ...base, image: "/media/abc?v=1" }).openGraph?.images).toEqual([{ url: "/media/abc?v=1", alt: "কোর্স" }]);
    expect(pageMeta({ ...base, image: "https://evil.example/x.png" }).openGraph?.images).toMatchObject([{ url: "/opengraph-image.png" }]);
    expect(pageMeta({ ...base, image: null }).openGraph?.images).toMatchObject([{ url: "/opengraph-image.png" }]);
  });

  it("does not repeat the site name in a title that already has it", () => {
    const m = pageMeta({ ...base, title: "Shikhi.AI: x", absoluteTitle: true });
    expect(m.title).toEqual({ absolute: "Shikhi.AI: x" });
    expect(m.openGraph?.title).toBe("Shikhi.AI: x");
  });
});

describe("jsonLd", () => {
  it("cannot be broken out of by a course title", () => {
    const out = jsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual({ "@context": "https://schema.org", name: "</script><script>alert(1)</script>" });
  });
});
