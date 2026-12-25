import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { getSetting } from "@/server/settings/service";
import { getContact, saveContact } from "@/server/settings/contact";
import { makeUser, resetDb } from "../helpers/db";

const guards = vi.hoisted(() => ({ requireAdmin: vi.fn() }));
vi.mock("@/server/auth/guards", () => guards);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { saveContactAction } = await import("@/server/admin/actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}

describe("contact details and how to pay", () => {
  let adminId: string;
  beforeEach(async () => {
    await resetDb();
    const admin = await makeUser({ role: "ADMIN" });
    adminId = admin.id;
    guards.requireAdmin.mockResolvedValue(admin);
  });

  it("is empty until the owner fills it in", async () => {
    expect(await getContact()).toEqual({ phone: "", email: "", payment: "" });
  });

  it("saves all three, takes Bangla digits and leaves a line in the change log", async () => {
    expect(await saveContactAction(form({ phone: " ০১৭০০-০০০০০০ ", email: " help@example.com ", payment: "বিকাশ করুন\nতারপর জানান" }))).toEqual({ ok: true });
    expect(await getContact()).toEqual({ phone: "01700-000000", email: "help@example.com", payment: "বিকাশ করুন\nতারপর জানান" });
    expect(await db.auditLog.findMany({ select: { actorId: true, action: true } })).toEqual([{ actorId: adminId, action: "settings.contact" }]);
  });

  it("an emptied box disappears from the site", async () => {
    await saveContact({ phone: "01700000000", email: "help@example.com", payment: "x" }, adminId);
    expect(await saveContactAction(form({ phone: "", email: "", payment: "  " }))).toEqual({ ok: true });
    expect(await db.siteSetting.count()).toBe(0);
  });

  it("refuses a phone or email that is not one, and keeps what was there", async () => {
    await saveContact({ phone: "01700000000", email: "help@example.com", payment: "x" }, adminId);
    for (const bad of [{ phone: "call me", email: "" }, { phone: "javascript:1", email: "" }, { phone: "", email: "not-an-email" }]) {
      expect(await saveContactAction(form({ ...bad, payment: "" }))).toMatchObject({ ok: false });
    }
    expect(await getSetting("contact.phone")).toBe("01700000000");
    expect(await getSetting("payment.note")).toBe("x");
  });
});
