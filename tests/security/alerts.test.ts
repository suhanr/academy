import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { listSecurityEvents, markEventsSeen } from "@/server/security/alerts";
import { countUnseenEvents, recordSecurityEvent, SECURITY_EVENTS } from "@/server/security/events";
import { eventText } from "@/server/security/messages";
import { makeUser, resetDb } from "../helpers/db";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 25, 10, minute));
const event = (kind: string, minute: number, extra: object = {}) => db.securityEvent.create({ data: { kind, createdAt: at(minute), ...extra } });

beforeEach(resetDb);

describe("security events for the owner", () => {
  it("puts unread alerts first and lists the rest, newest first", async () => {
    await event("FAST_DOWNLOAD", 1);
    await event("ADMIN_LOGIN", 2);
    await event("BACKUP_FAILED", 3, { seenAt: at(4) });
    await event("TWO_STEP_FAILED", 5);
    const { unseen, recent } = await listSecurityEvents();
    expect(unseen.map((e) => e.kind)).toEqual(["TWO_STEP_FAILED", "FAST_DOWNLOAD"]);
    expect(recent.map((e) => e.kind)).toEqual(["BACKUP_FAILED", "ADMIN_LOGIN"]);
    expect(await countUnseenEvents()).toBe(unseen.length);
  });

  it("marks only what was on the screen", async () => {
    await event("FAST_DOWNLOAD", 1);
    await event("BACKUP_FAILED", 2);
    const [newest] = (await listSecurityEvents()).unseen;
    await event("TWO_STEP_FAILED", 3);
    await markEventsSeen(newest.at);
    expect((await listSecurityEvents()).unseen.map((e) => e.kind)).toEqual(["TWO_STEP_FAILED"]);
    expect(await countUnseenEvents()).toBe(1);
  });

  it("has a sentence without gaps for every kind, in both languages, also with nothing known", async () => {
    const user = await makeUser({ name: "রহিম $& {what}" });
    for (const kind of SECURITY_EVENTS) {
      await recordSecurityEvent({ kind });
      await recordSecurityEvent({ kind, userId: user.id, meta: { lessonTitle: "প্রথম পাঠ", device: "Chrome · Windows", left: 3, error: "DISK_FULL" } });
    }
    const { unseen, recent } = await listSecurityEvents();
    for (const lang of ["bn", "en"] as const) {
      for (const e of [...unseen, ...recent]) {
        const text = eventText(e, getT(lang), lang);
        expect(text.replace("{what}", ""), text).not.toMatch(/[{}]|undefined|null/);
        expect(text).not.toContain(e.kind);
      }
    }
    const said = (kind: string) => eventText([...unseen, ...recent].filter((e) => e.kind === kind && Object.keys(e.meta).length > 0)[0], getT("bn"), "bn");
    expect(said("FAST_DOWNLOAD")).toContain("“প্রথম পাঠ”");
    expect(said("RECOVERY_CODE_USED")).toContain("৩টি");
    expect(said("NEW_DEVICE")).toContain("Chrome · Windows");
    expect(said("NEW_DEVICE")).toContain("রহিম $&");
    expect(said("BACKUP_FAILED")).toContain("খালি জায়গা নেই");
  });

  it("shows a kind it does not know by its name", async () => {
    await event("SOMETHING_NEW", 1);
    const { recent } = await listSecurityEvents();
    expect(eventText(recent[0], getT("bn"), "bn")).toBe("SOMETHING_NEW");
  });
});
