import { expect, it } from "vitest";
import { bankRows, payMethodKey } from "@/lib/pay";
import { normalizeAccount, normalizePhone, normalizeReference, normalizeRocket, normalizeTrx } from "@/lib/phone";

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
it("reads a Rocket account with or without its check digit", () => {
  expect(normalizeRocket("০১৭১২-৩৪৫৬৭৮")).toBe("01712345678");
  expect(normalizeRocket("+880 1712 345678 9")).toBe("017123456789");
  for (const v of ["", "0171234567", "0171234567890", "+44 7911 123456"]) expect(normalizeRocket(v), v).toBeNull();
});
it("reads a bank account, or its last digits, and the bank's reference", () => {
  expect(normalizeAccount("১১১ ২২২-৩৩৩")).toBe("111222333");
  expect(normalizeAccount("4321")).toBe("4321");
  for (const v of ["", "123", "1".repeat(21), "my account"]) expect(normalizeAccount(v), v).toBeNull();
  expect(normalizeReference(" ft/27-0012 ab ")).toBe("FT/27-0012AB");
  for (const v of ["", "a/b", "------", "AB_12345", "x".repeat(31)]) expect(normalizeReference(v), v).toBeNull();
});
it("splits the owner's bank lines and offers to copy the numbers", () => {
  expect(bankRows("Current account:\r\n\r\nBank: Example Bank\n A/C : 111 222-3334\nশাখা: ঢাকা\nRouting: ০০০১১১২২২\nCode: AB12\nSend before noon")).toEqual([
    { label: "", value: "Current account", copy: false },
    { label: "Bank", value: "Example Bank", copy: false },
    { label: "A/C", value: "111 222-3334", copy: true },
    { label: "শাখা", value: "ঢাকা", copy: false },
    { label: "Routing", value: "০০০১১১২২২", copy: true },
    { label: "Code", value: "AB12", copy: false },
    { label: "", value: "Send before noon", copy: false },
  ]);
  expect(bankRows("")).toEqual([]);
});
it("names a method", () => {
  expect(["nagad", "bank", null].map(payMethodKey)).toEqual(["class.pay.nagad", "class.pay.bank", "class.pay.bkash"]);
});
