import { LESSON_FILE_TYPES } from "@/server/files/storage";
import { sniffImage } from "@/server/media/sniff";

/** The names inside a zip file, read from its table of contents; null when it is not a zip. */
function zipNames(b: Buffer): string[] | null {
  if (b.length < 22 || b.readUInt32LE(0) !== 0x04034b50) return null;
  // The end record sits at the very end, behind a comment of at most 64 KB.
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > b.length) return null;
  const names: string[] = [];
  let at = b.readUInt32LE(end + 16);
  for (let left = b.readUInt16LE(end + 10); left > 0; left--) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== 0x02014b50) return null;
    const nameLen = b.readUInt16LE(at + 28);
    names.push(b.toString("utf8", at + 46, at + 46 + nameLen));
    at += 46 + nameLen + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
  }
  return names;
}

function isPlainText(b: Buffer): boolean {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(b);
    // Control characters mean some other format that happens to be valid UTF-8.
    return text.trim() !== "" && !/[\u0000-\u0008\u000e-\u001f]/.test(text);
  } catch {
    return false;
  }
}

/** The folder every Office file of a kind contains. */
const OFFICE: Record<string, string> = { docx: "word/", xlsx: "xl/", pptx: "ppt/" };

/**
 * The extension of an allowed lesson file whose bytes match its name, else null. A program renamed
 * to "notes.pdf" is refused, and so are Office files that carry macros.
 */
export function fileKind(fileName: string, b: Buffer): string | null {
  const ext = /\.([a-z]{3,4})$/i.exec(fileName)?.[1]?.toLowerCase() ?? "";
  if (!Object.hasOwn(LESSON_FILE_TYPES, ext) || b.length === 0) return null;
  const ok = (): boolean => {
    if (ext === "pdf") return b.subarray(0, 1024).includes("%PDF-");
    if (ext === "png") return sniffImage(b)?.mime === "image/png";
    if (ext === "jpg" || ext === "jpeg") return sniffImage(b)?.mime === "image/jpeg";
    if (ext === "txt" || ext === "csv") return isPlainText(b);
    const names = zipNames(b);
    if (!names) return false;
    const folder = OFFICE[ext];
    return !folder || (names.includes("[Content_Types].xml") && names.some((n) => n.startsWith(folder)) && !names.some((n) => n.endsWith("vbaProject.bin")));
  };
  return ok() ? ext : null;
}
