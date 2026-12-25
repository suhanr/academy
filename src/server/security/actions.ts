"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import type { MessageKey } from "@/lib/i18n/en";
import { getClientIp } from "@/server/auth/client-ip";
import { readSessionToken } from "@/server/auth/cookies";
import { authErrorKey } from "@/server/auth/error-key";
import { AuthError } from "@/server/auth/errors";
import { ForbiddenError, requireAdmin } from "@/server/auth/guards";
import { assertOwnPassword, cancelPairing, confirmPairing, renewRecoveryCodes, startPairing, turnOffTwoStep } from "@/server/auth/two-step";
import { BackupError } from "@/server/backup/errors";
import { setBackupPassword, startBackup } from "@/server/backup/service";
import { logUnexpected } from "@/server/log";
import { markEventsSeen } from "./alerts";
import { backupErrorKey } from "./messages";

export type SecurityResult = { ok: true; codes?: string[] } | { ok: false; error: MessageKey };

const password = z.string().max(1024);
const codeForm = z.object({ code: z.string().max(64) });
const passwordAndCode = z.object({ password, code: z.string().max(64) });
const backupForm = z.object({ password, backupPassword: password });

/** Runs an action after its guard, refreshes the page and the number in the menu, and maps errors. */
async function run(name: string, body: () => Promise<string[] | void>): Promise<SecurityResult> {
  try {
    const codes = await body();
    revalidatePath("/admin", "layout");
    return codes ? { ok: true, codes } : { ok: true };
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    if (e instanceof BackupError) return { ok: false, error: backupErrorKey(e.code) };
    if (!(e instanceof AuthError)) logUnexpected(name, e);
    return { ok: false, error: authErrorKey(e) };
  }
}

const INVALID: SecurityResult = { ok: false, error: "auth.invalidInput" };
const clientIp = async () => getClientIp((await headers()).get("x-forwarded-for"));

export async function startPairingAction(): Promise<SecurityResult> {
  const admin = await requireAdmin();
  return run("startPairingAction", () => startPairing(admin.id));
}

export async function cancelPairingAction(): Promise<SecurityResult> {
  const admin = await requireAdmin();
  return run("cancelPairingAction", () => cancelPairing(admin.id));
}

/** The answer carries the recovery codes: the only time they can be read. */
export async function confirmPairingAction(form: FormData): Promise<SecurityResult> {
  const admin = await requireAdmin();
  const parsed = codeForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return INVALID;
  return run("confirmPairingAction", async () => confirmPairing(admin.id, parsed.data.code, { ip: await clientIp(), sessionToken: await readSessionToken() }));
}

export async function turnOffTwoStepAction(form: FormData): Promise<SecurityResult> {
  const admin = await requireAdmin();
  const parsed = passwordAndCode.safeParse(Object.fromEntries(form));
  if (!parsed.success) return INVALID;
  return run("turnOffTwoStepAction", async () => turnOffTwoStep(admin.id, parsed.data.password, parsed.data.code, await clientIp()));
}

export async function renewCodesAction(form: FormData): Promise<SecurityResult> {
  const admin = await requireAdmin();
  const parsed = passwordAndCode.safeParse(Object.fromEntries(form));
  if (!parsed.success) return INVALID;
  return run("renewCodesAction", () => renewRecoveryCodes(admin.id, parsed.data.password, parsed.data.code));
}

/** `upTo`: the time of the newest alert that was on the screen. */
export async function markEventsSeenAction(upTo: string): Promise<SecurityResult> {
  await requireAdmin();
  const parsed = z.iso.datetime().safeParse(upTo);
  if (!parsed.success) return INVALID;
  return run("markEventsSeenAction", () => markEventsSeen(new Date(parsed.data)));
}

export async function setBackupPasswordAction(form: FormData): Promise<SecurityResult> {
  const admin = await requireAdmin();
  const parsed = backupForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return INVALID;
  const { password: own, backupPassword } = parsed.data;
  // The login password is known to more places (browsers, phones) and changes: it must not open backups.
  if (backupPassword === own) return { ok: false, error: "security.error.samePassword" };
  return run("setBackupPasswordAction", async () => {
    await assertOwnPassword(admin.id, own);
    await setBackupPassword(backupPassword, admin.id);
  });
}

/** Starts a backup and answers at once; the page shows how it goes. */
export async function startBackupAction(): Promise<SecurityResult> {
  const admin = await requireAdmin();
  return run("startBackupAction", async () => {
    await startBackup(admin.id);
  });
}
