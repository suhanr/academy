import type { MessageKey } from "@/lib/i18n/en";
import { toAsciiDigits } from "@/lib/phone";

/** The ways the fee can be sent, in the order they are offered. Each has a setting `payment.<method>`. */
export const PAY_METHODS = ["bkash", "nagad", "rocket", "bank"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

/** The name of a method as it is stored on an order. */
export const payMethodKey = (method: string | null): MessageKey => `class.pay.${PAY_METHODS.find((m) => m === method) ?? "bkash"}`;

/** Room for a bank's name, the account and its codes. */
export const BANK_MAX = 600;

export type BankRow = { label: string; value: string; copy: boolean };

/** The owner's bank lines, "label: value" each. What holds a number of six digits or more is worth a copy button. */
export function bankRows(text: string): BankRow[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const at = line.indexOf(":");
      const value = at > 0 ? line.slice(at + 1).trim() : "";
      if (!value) return { label: "", value: line.replace(/:$/, "").trim(), copy: false };
      return { label: line.slice(0, at).trim(), value, copy: /\d{6}/.test(toAsciiDigits(value).replace(/[\s-]/g, "")) };
    });
}
