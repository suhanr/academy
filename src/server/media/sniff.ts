// Works out what an uploaded file really is from its first bytes (never from the file name or
// the browser's claim), and reads its pixel size. SVG is deliberately not accepted: it can carry
// script, and it would be served from our own origin.

export type ImageInfo = { mime: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; ext: "jpg" | "png" | "webp" | "gif"; width: number | null; height: number | null };

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function jpegSize(b: Buffer): [number, number] | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = b[i + 1]!;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = b.readUInt16BE(i + 2);
    // SOF0..SOF15 except DHT (c4), JPG (c8) and DAC (cc) carry the frame size.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    }
    i += 2 + len;
  }
  return null;
}

function webpSize(b: Buffer): [number, number] | null {
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X" && b.length >= 30) return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === "VP8 " && b.length >= 30) return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === "VP8L" && b.length >= 25) {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return null;
}

/** Returns the image type and size, or null when the bytes are not a JPEG, PNG, WebP or GIF. */
export function sniffImage(b: Buffer): ImageInfo | null {
  if (b.length < 32) return null;
  if (b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG" && b.toString("ascii", 12, 16) === "IHDR") {
    return { mime: "image/png", ext: "png", width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    const size = jpegSize(b);
    return { mime: "image/jpeg", ext: "jpg", width: size?.[0] ?? null, height: size?.[1] ?? null };
  }
  const head = b.toString("ascii", 0, 6);
  if (head === "GIF87a" || head === "GIF89a") {
    return { mime: "image/gif", ext: "gif", width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  }
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const size = webpSize(b);
    return { mime: "image/webp", ext: "webp", width: size?.[0] ?? null, height: size?.[1] ?? null };
  }
  return null;
}
