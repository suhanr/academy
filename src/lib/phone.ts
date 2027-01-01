/** Bangla and Arabic-Indic digits as ASCII ones: both keyboards are in use. */
export function toAsciiDigits(value: string): string {
  return value
    .trim()
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** "+880 1712-345678", "৮৮০১৭১২৩৪৫৬৭৮" and "01712345678" are one number: 01712345678. Abroad keeps its +. Null when it is no number. */
export function normalizePhone(value: string): string | null {
  const digits = toAsciiDigits(value).replace(/[\s().-]/g, "");
  const local = digits.replace(/^(\+|00)?88(?=01)/, "");
  if (/^01[3-9]\d{8}$/.test(local)) return local;
  const abroad = digits.replace(/^00/, "+");
  return /^\+(?!880)\d{8,15}$/.test(abroad) ? abroad : null;
}

/** A TrxID as bKash and Nagad print it: letters and digits, upper case. Null when it cannot be one. */
export function normalizeTrx(value: string): string | null {
  const id = toAsciiDigits(value).replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9]{6,30}$/.test(id) ? id : null;
}
