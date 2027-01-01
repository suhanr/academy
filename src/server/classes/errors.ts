import type { MessageKey } from "@/lib/i18n/en";

export type ClassErrorCode = "NOT_FOUND" | "INVALID_INPUT" | "SLOT_FULL" | "SLOT_CLOSED" | "ALREADY_IN" | "TRX_USED" | "HAS_STUDENTS" | "NO_ORDER" | "NOT_READY" | "BEGUN";

export class ClassError extends Error {
  constructor(readonly code: ClassErrorCode, message?: string) {
    super(message ?? code);
    this.name = "ClassError";
  }
}

export const CLASS_KEYS: Record<ClassErrorCode, MessageKey> = {
  NOT_FOUND: "admin.error.notFound",
  INVALID_INPUT: "admin.error.invalidInput",
  SLOT_FULL: "class.error.slotFull",
  SLOT_CLOSED: "class.error.slotClosed",
  ALREADY_IN: "class.error.alreadyIn",
  TRX_USED: "class.error.trxUsed",
  HAS_STUDENTS: "class.error.hasStudents",
  NO_ORDER: "class.error.noOrder",
  NOT_READY: "class.error.notReady",
  BEGUN: "class.error.begun",
};
