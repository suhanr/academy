import { expect, it } from "vitest";
import { normalizePhone, normalizeTrx } from "@/lib/phone";

it("reads a Bangladeshi number however it is typed", () => {
  for (const v of ["01712345678", " ০১৭১২৩৪৫৬৭৮ ", "+880 1712-345678", "8801712345678", "008801712345678"]) expect(normalizePhone(v), v).toBe("01712345678");
});
it("keeps a number from abroad and refuses the rest", () => {
  expect(normalizePhone("+44 7911 123456")).toBe("+447911123456");
  for (const v of ["", "12345", "01212345678", "0171234567", "+8801212345678", "phone"]) expect(normalizePhone(v), v).toBeNull();
});
it("reads a TrxID with spaces, small letters and Bangla digits", () => {
  expect(normalizeTrx(" bgk ৭ab12c9 ")).toBe("BGK7AB12C9");
  for (const v of ["", "abc", "A1B2-C3D4", "x".repeat(31)]) expect(normalizeTrx(v), v).toBeNull();
});
