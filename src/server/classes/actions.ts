"use server";

// Admin actions of the live course. Every export is a public HTTP endpoint: export ONLY async
// functions, and `requireAdmin()` comes FIRST in each of them.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseDhakaLocal } from "@/lib/dhaka-input";
import { BANK_MAX, PAY_METHODS } from "@/lib/pay";
import { normalizePhone, normalizeRocket, toAsciiDigits } from "@/lib/phone";
import { DAY_MIN } from "@/lib/schedule";
import { requireAdmin } from "@/server/auth/guards";
import type { AdminCreateResult, AdminResult } from "@/server/admin/result";
import { runAdminAction } from "@/server/admin/run";
import { markOrderPaid } from "@/server/payments/orders";
import { savePayTo } from "@/server/settings/pay-to";
import { moveLearner, rejectPayment, removeLearner } from "./admission";
import { createLiveCourse, editOutline, placeSyllabus, saveLiveFacts, setLivePublished, type OutlineOp } from "./course";
import { announceChange, mailAdmitted, mailRejected } from "./notify";
import { addMeeting, createSlot, deleteMeeting, deleteSlot, moveMeeting, postponeFrom, saveNote, setAttendance, setCancelled, updateSlot, type Change, type SlotInput } from "./slots";

const INVALID = { ok: false, error: "admin.error.invalidInput" } as const;
const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const textOf = (form: FormData, name: string): string => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};
/** NaN when it is no whole number: the services refuse that. */
const numberOf = (form: FormData, name: string): number => {
  const v = toAsciiDigits(textOf(form, name));
  return /^\d{1,8}$/.test(v) ? Number(v) : NaN;
};

/** Everything a visitor, a student or the admin sees of the live course may have changed. */
function refresh(): void {
  revalidatePath("/", "layout");
}

async function run(name: string, body: () => Promise<unknown>): Promise<AdminResult> {
  return runAdminAction(name, async () => {
    await body();
    refresh();
    return { ok: true as const };
  });
}

// ---------- Course ----------

export async function createLiveCourseAction(): Promise<AdminResult> {
  const admin = await requireAdmin();
  return run("createLiveCourseAction", () => createLiveCourse(admin.id));
}

export async function saveLiveFactsAction(courseId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(courseId)) return INVALID;
  // The fee has a form of its own; the texts share one.
  const texts = (["title", "summary", "description", "outcomes", "requirements", "instructorName", "instructorTitle", "instructorBio", "instructorImage"] as const).filter((f) => form.has(f));
  const facts = { ...Object.fromEntries(texts.map((f) => [f, textOf(form, f)])), ...(form.has("priceBdt") ? { priceBdt: numberOf(form, "priceBdt") } : {}) };
  return run("saveLiveFactsAction", () => saveLiveFacts(courseId, facts, admin.id));
}

export async function setLivePublishedAction(courseId: string, published: boolean): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(courseId) || typeof published !== "boolean") return INVALID;
  return run("setLivePublishedAction", () => setLivePublished(courseId, published, admin.id));
}

export async function placeSyllabusAction(courseId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(courseId)) return INVALID;
  return run("placeSyllabusAction", () => placeSyllabus(courseId, admin.id));
}

export async function outlineAction(courseId: string, op: OutlineOp): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(courseId)) return INVALID;
  return run("outlineAction", () => editOutline(courseId, op, admin.id));
}

/** The same for a form: `base` names the change and its row, the fields hold the words. */
export async function outlineFormAction(courseId: string, base: { do: "addModule" | "module" | "addTopic" | "topic"; id?: string }, form: FormData): Promise<AdminResult> {
  return outlineAction(courseId, { ...base, title: textOf(form, "title"), subtitle: textOf(form, "subtitle"), description: textOf(form, "description") } as OutlineOp);
}

// ---------- Slots ----------

const TIMES = 4;
function readSlotForm(form: FormData): SlotInput | null {
  const weekly: number[] = [];
  for (let i = 1; i <= TIMES; i++) {
    const day = textOf(form, `day${i}`);
    if (day === "") continue;
    const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(textOf(form, `time${i}`));
    if (!/^[0-6]$/.test(day) || !time) return null;
    weekly.push(Number(day) * DAY_MIN + Number(time[1]) * 60 + Number(time[2]));
  }
  return {
    name: textOf(form, "name"), weekly, startsOn: new Date(`${textOf(form, "startsOn")}T00:00:00Z`), durationMin: numberOf(form, "durationMin"), seats: numberOf(form, "seats"),
    meetingUrl: textOf(form, "meetingUrl"), open: form.get("open") === "1",
  };
}

export async function createSlotAction(courseId: string, form: FormData): Promise<AdminCreateResult> {
  const admin = await requireAdmin();
  const input = readSlotForm(form);
  if (!isId(courseId) || !input) return INVALID;
  return runAdminAction("createSlotAction", async () => {
    const id = await createSlot(courseId, input, admin.id);
    refresh();
    return { ok: true as const, id };
  });
}

export async function updateSlotAction(slotId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const input = readSlotForm(form);
  if (!isId(slotId) || !input) return INVALID;
  return run("updateSlotAction", () => updateSlot(slotId, input, admin.id));
}

export async function deleteSlotAction(slotId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(slotId)) return INVALID;
  return runAdminAction("deleteSlotAction", async () => {
    await deleteSlot(slotId, admin.id);
    // Not the page of the slot itself: it is gone, and the button leads back to the list.
    revalidatePath("/admin/slots");
    return { ok: true as const };
  });
}

// ---------- One class ----------

const wantsNotice = (form: FormData) => form.get("notify") === "1";
async function change(name: string, form: FormData, adminId: string, body: () => Promise<Change>): Promise<AdminResult> {
  return run(name, async () => {
    const done = await body();
    if (wantsNotice(form)) await announceChange(done, adminId);
  });
}

export async function moveClassAction(classId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const startsAt = parseDhakaLocal(textOf(form, "startsAt"));
  if (!isId(classId) || !startsAt) return INVALID;
  return change("moveClassAction", form, admin.id, () => moveMeeting(classId, { startsAt, durationMin: numberOf(form, "durationMin") }, admin.id));
}

export async function postponeClassAction(classId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(classId)) return INVALID;
  return change("postponeClassAction", form, admin.id, () => postponeFrom(classId, admin.id));
}

export async function cancelClassAction(classId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(classId)) return INVALID;
  return change("cancelClassAction", form, admin.id, () => setCancelled(classId, true, admin.id));
}

export async function restoreClassAction(classId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(classId)) return INVALID;
  return run("restoreClassAction", () => setCancelled(classId, false, admin.id));
}

export async function addClassAction(slotId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const startsAt = parseDhakaLocal(textOf(form, "startsAt"));
  if (!isId(slotId) || !startsAt) return INVALID;
  return run("addClassAction", () => addMeeting(slotId, { title: textOf(form, "title"), startsAt, durationMin: numberOf(form, "durationMin") }, admin.id));
}

export async function deleteClassAction(classId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(classId)) return INVALID;
  return runAdminAction("deleteClassAction", async () => {
    await deleteMeeting(classId, admin.id);
    revalidatePath("/admin/slots", "layout");
    return { ok: true as const };
  });
}

export async function saveNoteAction(classId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(classId)) return INVALID;
  return run("saveNoteAction", () => saveNote(classId, textOf(form, "note"), admin.id));
}

export async function saveAttendanceAction(classId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const present = form.getAll("present").filter(isId);
  if (!isId(classId) || present.length > 1000) return INVALID;
  return run("saveAttendanceAction", () => setAttendance(classId, present, admin.id));
}

// ---------- Admissions ----------

export async function confirmPaymentAction(orderId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(orderId)) return INVALID;
  return run("confirmPaymentAction", async () => {
    await markOrderPaid(orderId, admin.id);
    await mailAdmitted(orderId);
  });
}

export async function rejectPaymentAction(orderId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(orderId)) return INVALID;
  return run("rejectPaymentAction", async () => {
    await rejectPayment(orderId, admin.id);
    await mailRejected(orderId);
  });
}

export async function moveLearnerAction(userId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const slotId = textOf(form, "slotId");
  if (!isId(userId) || !isId(slotId)) return INVALID;
  return run("moveLearnerAction", () => moveLearner(userId, slotId, admin.id));
}

export async function removeLearnerAction(userId: string, courseId: string): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (!isId(userId) || !isId(courseId)) return INVALID;
  return run("removeLearnerAction", () => removeLearner(userId, courseId, admin.id));
}

const orNothing = (read: (v: string) => string | null) => z.string().max(40).transform((v, ctx) => (v.trim() === "" ? "" : (read(v) ?? (ctx.addIssue("number"), z.NEVER))));
const payToSchema = z.object({
  bkash: orNothing(normalizePhone),
  nagad: orNothing(normalizePhone),
  rocket: orNothing(normalizeRocket),
  bank: z.string().transform((v) => v.replace(/\r\n/g, "\n").trim()).pipe(z.string().max(BANK_MAX)),
});

/** Where the fee goes. Students read it while paying. */
export async function savePayToAction(form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  const parsed = payToSchema.safeParse(Object.fromEntries(PAY_METHODS.map((m) => [m, textOf(form, m)])));
  if (!parsed.success) return INVALID;
  return run("savePayToAction", () => savePayTo(parsed.data, admin.id));
}
