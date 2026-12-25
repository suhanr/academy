import type { MessageKey } from "@/lib/i18n/en";
import { formatNumber } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { AUTH_FORM_ERROR_KEYS } from "@/server/auth/error-key";
import type { BackupErrorCode } from "@/server/backup/errors";
import { isSecurityEvent, type SecurityEventRow } from "./alerts";
import { isAuditAction, type Change } from "./audit-view";

type T = (key: MessageKey) => string;

const BACKUP_KEYS: Partial<Record<string, MessageKey>> = {
  NO_KEY: "security.backup.error.noKey",
  WEAK_PASSWORD: "security.backup.error.weak",
  BUSY: "security.backup.error.busy",
  DISK_FULL: "security.backup.error.diskFull",
  INTERRUPTED: "security.backup.error.interrupted",
} satisfies Partial<Record<BackupErrorCode | "INTERRUPTED", MessageKey>>;

export function backupErrorKey(code: BackupErrorCode): MessageKey {
  return BACKUP_KEYS[code] ?? "error.generic";
}

/** Every error a form on /admin/security can show, for the client components. */
export function securityErrors(t: T): Record<string, string> {
  const keys = new Set<MessageKey>([...AUTH_FORM_ERROR_KEYS, ...Object.values(BACKUP_KEYS).filter((k) => k !== undefined), "security.error.samePassword"]);
  return Object.fromEntries([...keys].map((k) => [k, t(k)]));
}

/** Why a backup failed: our own words where there are some, else the technical reason as it is. */
export function backupFailure(error: string | null, t: T): string {
  const key = error === null ? undefined : BACKUP_KEYS[error];
  return key ? t(key) : (error ?? "");
}

// A function as the replacement: a name with "$&" in it must stay as it is.
const fill = (sentence: string, values: Record<string, string>) => sentence.replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);
const text = (value: unknown) => (typeof value === "string" ? value : "");

export function eventText(event: SecurityEventRow, t: T, lang: Lang): string {
  if (!isSecurityEvent(event.kind)) return event.kind;
  const { meta } = event;
  const what = {
    FAST_DOWNLOAD: text(meta.lessonTitle) || t("security.gone"),
    RECOVERY_CODE_USED: typeof meta.left === "number" ? formatNumber(meta.left, lang) : "?",
    BACKUP_FAILED: backupFailure(text(meta.error), t),
  }[event.kind as string];
  return fill(t(`security.event.${event.kind}`), { who: event.who ?? t("security.someone"), what: what ?? (text(meta.device) || t("devices.unknown")) }).trim();
}

export function changeText(change: Change, t: T): string {
  if (!isAuditAction(change.action)) return `${t("security.audit.other")} ${change.action}${change.what ? ` (${change.what})` : ""}`;
  return fill(t(`security.audit.${change.action}`), { what: change.what ?? t("security.gone") });
}

const FIELD_KEYS: Partial<Record<string, MessageKey>> = {
  title: "security.field.title",
  summary: "security.field.summary",
  description: "security.field.description",
  priceBdt: "security.field.price",
  thumbnailUrl: "security.field.cover",
  coverTheme: "security.field.cover",
  category: "security.field.category",
  level: "security.field.level",
  instructorName: "security.field.instructor",
  instructorTitle: "security.field.instructor",
  instructorBio: "security.field.instructor",
  instructorImage: "security.field.instructor",
  outcomes: "security.field.outcomes",
  requirements: "security.field.requirements",
  durationSec: "security.field.duration",
  body: "security.field.text",
  blocks: "security.field.blocks",
  sequential: "security.field.sequential",
};
/** A form that saves everything at once names every field, which says nothing. */
const FIELDS_SHOWN = 4;

export function fieldsText(fields: string[], t: T): string {
  const names = [...new Set(fields.map((f) => (FIELD_KEYS[f] ? t(FIELD_KEYS[f]) : f)))];
  return names.length <= FIELDS_SHOWN ? names.join(", ") : "";
}
