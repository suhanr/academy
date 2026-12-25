import { describe, expect, it } from "vitest";
import { sha256 } from "@/lib/tokens";
import { encodeQr, formatBits, qrPath, reedSolomon, versionBits, type QrMatrix } from "@/server/security/qr";

const rows = (q: QrMatrix) => Array.from({ length: q.size }, (_, y) => Array.from({ length: q.size }, (_, x) => (q.dark(x, y) ? "1" : "0")).join(""));

/** Reads a one-block code (versions 1 to 3 at level M) back the way a scanner does. */
function readSmall(q: QrMatrix): string {
  const version = (q.size - 17) / 4;
  let format = 0;
  for (let i = 0; i < 8; i++) format |= Number(q.dark(q.size - 1 - i, 8)) << i;
  const mask = [0, 1, 2, 3, 4, 5, 6, 7].find((m) => (formatBits(m) & 0xff) === format) ?? -1;
  const masked = (x: number, y: number) =>
    [(x + y) % 2, y % 2, x % 3, (x + y) % 3, (Math.floor(x / 3) + Math.floor(y / 2)) % 2, ((x * y) % 2) + ((x * y) % 3), (((x * y) % 2) + ((x * y) % 3)) % 2, (((x + y) % 2) + ((x * y) % 3)) % 2][mask] === 0;
  const fixed = (x: number, y: number) => {
    const last = q.size - 1;
    const align = q.size - 7;
    return (x < 9 && y < 9) || (x > last - 8 && y < 9) || (x < 9 && y > last - 8) || x === 6 || y === 6 || (version > 1 && Math.abs(x - align) <= 2 && Math.abs(y - align) <= 2);
  };
  const bits: number[] = [];
  let up = true;
  for (let right = q.size - 1; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < q.size; i++) {
      const y = up ? q.size - 1 - i : i;
      for (const x of [right, right - 1]) if (!fixed(x, y)) bits.push(Number(q.dark(x, y) !== masked(x, y)));
    }
  }
  const take = (n: number) => bits.splice(0, n).reduce((acc, b) => acc * 2 + b, 0);
  expect(take(4)).toBe(4); // byte mode
  const length = take(8);
  return Buffer.from(Array.from({ length }, () => take(8))).toString("utf8");
}

describe("QR code", () => {
  it("computes the error correction of the example in the standard", () => {
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(reedSolomon(data, 10)).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it("writes the format and version bits of the standard's examples", () => {
    expect(formatBits(0b101).toString(2).padStart(15, "0")).toBe("100000011001110");
    expect(versionBits(7).toString(2).padStart(18, "0")).toBe("000111110010010100");
  });

  it("reads back what it wrote", () => {
    for (const text of ["a", "Hello, world!", "আগে কমনসেন্স", "https://example.com/a?b=c"]) expect(readSmall(encodeQr(text))).toBe(text);
  });

  it("picks the smallest version and refuses text that does not fit", () => {
    expect(encodeQr("x".repeat(14)).size).toBe(21);
    expect(encodeQr("x".repeat(15)).size).toBe(25);
    expect(encodeQr("x".repeat(152)).size).toBe(8 * 4 + 17);
    expect(encodeQr("x".repeat(666)).size).toBe(20 * 4 + 17);
    expect(() => encodeQr("x".repeat(667))).toThrow();
  });

  it("draws three corner squares and the timing lines", () => {
    const q = encodeQr("otpauth://totp/x?secret=ABC");
    const corner = ["1111111", "1000001", "1011101", "1011101", "1011101", "1000001", "1111111"];
    const grid = rows(q);
    expect(grid.slice(0, 7).map((r) => r.slice(0, 7))).toEqual(corner);
    expect(grid.slice(0, 7).map((r) => r.slice(-7))).toEqual(corner);
    expect(grid.slice(-7).map((r) => r.slice(0, 7))).toEqual(corner);
    expect(grid[6].slice(8, -8)).toMatch(/^(10)*1$/);
  });

  // This exact code was compared with two other encoders and read by two scanners; the hash keeps a
  // code with several blocks and version bits from changing unnoticed.
  it("keeps a verified version 7 code as it was", () => {
    const text = "otpauth://totp/Shikhi.AI:admin%40example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Shikhi.AI&note=golden-sample";
    const q = encodeQr(text);
    expect(q.size).toBe(7 * 4 + 17);
    expect(sha256(rows(q).join("\n"))).toBe("0d6f132749594f8b00b8a92e745f3b9741d8a6921deb86a1d6c8ec5fcfe8fed0");
  });

  it("draws the same squares as one path with a light border", () => {
    const { size, path } = qrPath("Hello, world!");
    expect(size).toBe(21 + 8);
    expect(path.startsWith("M4 4h7v1h-7z")).toBe(true);
    const drawn = [...path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)].reduce((sum, m) => sum + Number(m[3]), 0);
    expect(drawn).toBe(rows(encodeQr("Hello, world!")).join("").replace(/0/g, "").length);
  });
});
