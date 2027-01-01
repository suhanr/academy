"use server";

// Every export is a publicly callable endpoint: `requireAdmin()` first.

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { recordAudit } from "@/server/audit";
import { requireAdmin } from "@/server/auth/guards";
import type { AdminResult } from "@/server/admin/result";
import { runAdminAction } from "@/server/admin/run";
import { setSetting } from "@/server/settings/service";
import { getLiveCourse } from "@/server/classes/course";
import { SITE_COOKIE } from "./mode";

/** Shows every visitor the other site. Going live needs a published live course, or the site would be empty. */
export async function setSiteAction(site: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (site !== "full" && site !== "live") return { ok: false, error: "admin.error.invalidInput" };
  return runAdminAction("setSiteAction", async () => {
    if (site === "live" && (await getLiveCourse())?.status !== "PUBLISHED") return { ok: false as const, error: "class.error.notPublished" as const };
    await setSetting("site.mode", site === "live" ? "live" : "");
    await recordAudit({ actorId: admin.id, action: "site.switch", entityType: "SiteSetting", entityId: "site", meta: { site } });
    (await cookies()).delete(SITE_COOKIE);
    revalidatePath("/", "layout");
    return { ok: true as const };
  });
}

/** Lets this admin alone walk through the other site; "" ends it. */
export async function previewSiteAction(site: string): Promise<void> {
  await requireAdmin();
  const jar = await cookies();
  if (site === "full" || site === "live") {
    jar.set(SITE_COOKIE, site, { httpOnly: true, sameSite: "lax", secure: env.APP_URL.startsWith("https:"), path: "/", maxAge: 12 * 60 * 60 });
  } else {
    jar.delete(SITE_COOKIE);
  }
  revalidatePath("/", "layout");
  redirect("/admin");
}
