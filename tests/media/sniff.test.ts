import { describe, expect, it } from "vitest";
import { sniffImage } from "@/server/media/sniff";

const pad = (b: number[]) => Buffer.concat([Buffer.from(b), Buffer.alloc(64)]);

function png(w: number, h: number): Buffer {
  const b = Buffer.alloc(40);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

describe("sniffImage", () => {
  it("reads PNG type and size", () => {
    expect(sniffImage(png(640, 360))).toEqual({ mime: "image/png", ext: "png", width: 640, height: 360 });
  });

  it("reads JPEG size from the frame header, skipping other segments", () => {
    const app0 = [0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0)];
    const sof = [0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0xe8, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(sniffImage(pad([0xff, 0xd8, ...app0, ...sof]))).toMatchObject({ mime: "image/jpeg", width: 1000, height: 600 });
  });

  it("reads GIF size", () => {
    const b = Buffer.alloc(40);
    b.write("GIF89a", 0, "ascii");
    b.writeUInt16LE(120, 6);
    b.writeUInt16LE(80, 8);
    expect(sniffImage(b)).toEqual({ mime: "image/gif", ext: "gif", width: 120, height: 80 });
  });

  it("reads lossy and extended WebP size", () => {
    const lossy = Buffer.alloc(40);
    lossy.write("RIFF", 0, "ascii");
    lossy.write("WEBP", 8, "ascii");
    lossy.write("VP8 ", 12, "ascii");
    lossy.writeUInt16LE(300, 26);
    lossy.writeUInt16LE(200, 28);
    expect(sniffImage(lossy)).toMatchObject({ mime: "image/webp", width: 300, height: 200 });
    const ext = Buffer.alloc(40);
    ext.write("RIFF", 0, "ascii");
    ext.write("WEBP", 8, "ascii");
    ext.write("VP8X", 12, "ascii");
    ext.writeUIntLE(799, 24, 3);
    ext.writeUIntLE(449, 27, 3);
    expect(sniffImage(ext)).toMatchObject({ width: 800, height: 450 });
  });

  it("refuses SVG, HTML, scripts and tiny files whatever they are called", () => {
    for (const text of ['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'.padEnd(80), "<html><script>alert(1)</script></html>".padEnd(80), "GIF89a"]) {
      expect(sniffImage(Buffer.from(text))).toBeNull();
    }
    expect(sniffImage(Buffer.alloc(100))).toBeNull();
  });
});
