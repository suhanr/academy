import { beforeEach, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const who = vi.fn<() => { role: string } | null>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined) }) }));
vi.mock("@/server/auth/guards", () => ({ getCurrentUser: async () => who() }));

import { setSetting } from "@/server/settings/service";
import { getBrand, getPublicSite, getSite, SITE_COOKIE } from "@/server/site/mode";
import { resetDb } from "../helpers/db";

beforeEach(async () => {
  await resetDb();
  jar.clear();
  who.mockReturnValue(null);
});

it("is Shikhi.AI until the switch is pressed", async () => {
  expect([await getSite(), await getBrand("bn")]).toEqual(["full", "Shikhi.AI"]);
  await setSetting("site.mode", "live");
  expect([await getSite(), await getBrand("bn"), await getBrand("en")]).toEqual(["live", "এআই একাডেমি", "AI Academy"]);
});

it("lets only an admin look at the other site", async () => {
  jar.set(SITE_COOKIE, "live");
  expect(await getSite()).toBe("full");
  who.mockReturnValue({ role: "STUDENT" });
  expect(await getSite()).toBe("full");
  who.mockReturnValue({ role: "ADMIN" });
  expect([await getSite(), await getPublicSite()]).toEqual(["live", "full"]);
  jar.set(SITE_COOKIE, "nonsense");
  expect(await getSite()).toBe("full");
});
