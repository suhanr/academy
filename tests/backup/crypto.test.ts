import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { CHUNK_BYTES, decrypt, encrypt, newBackupKey, type BackupKey } from "@/server/backup/crypto";
import { jsonRecord, readRecords, readRowsJson, recordHead, rowsRecord } from "@/server/backup/records";

const PASSWORD = "সবুজ নদী আর তিনটা নৌকা";
const HEADER = 89;
let key: BackupKey;

/** A stream that arrives in pieces of `size` bytes. */
async function* inPieces(data: Buffer, size: number): AsyncGenerator<Buffer> {
  for (let i = 0; i < data.length; i += size) yield data.subarray(i, i + size);
}
async function collect(source: AsyncIterable<Buffer>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of source) parts.push(part);
  return Buffer.concat(parts);
}
const seal = (data: Buffer, size = 10_000) => collect(encrypt(inPieces(data, size), key));
const read = (data: Buffer, password = PASSWORD, size = 7_001) => collect(decrypt(inPieces(data, size), password));

beforeAll(async () => {
  key = await newBackupKey(PASSWORD);
});

describe("backup encryption", () => {
  it("reads back what it wrote, at every length around a chunk border and in any piece size", async () => {
    for (const length of [0, 1, 1000, CHUNK_BYTES - 1, CHUNK_BYTES, CHUNK_BYTES + 1, 2 * CHUNK_BYTES, 200_001]) {
      const plain = randomBytes(length);
      const sealed = await seal(plain, length % 2 ? 999 : 300_000);
      expect((await read(sealed)).equals(plain), String(length)).toBe(true);
    }
    const plain = randomBytes(500);
    expect((await read(await seal(plain, 1), PASSWORD, 1)).equals(plain)).toBe(true);
  }, 30_000);

  it("shows nothing of the content and never writes the same file twice", async () => {
    const plain = Buffer.from("খুব গোপন লেখা".repeat(50));
    const [a, b] = [await seal(plain), await seal(plain)];
    expect(a.includes(Buffer.from("গোপন"))).toBe(false);
    expect(a.subarray(HEADER).equals(b.subarray(HEADER))).toBe(false);
  });

  it("keeps only the public half: the stored key opens nothing", async () => {
    const other = await newBackupKey(PASSWORD);
    expect(other.salt.equals(key.salt)).toBe(false);
    expect(other.publicKey.equals(key.publicKey)).toBe(false);
    expect(Object.keys(key).sort()).toEqual(["publicKey", "salt"]);
  });

  it("refuses a wrong password, and takes the same words typed a little differently", async () => {
    const sealed = await seal(Buffer.from("x"));
    expect((await read(sealed, ` ${PASSWORD.replaceAll(" ", "  ")} `)).toString()).toBe("x");
    await expect(read(sealed, `${PASSWORD}।`)).rejects.toMatchObject({ code: "WRONG_PASSWORD" });
    // য় as one code point and as য with a nukta.
    const nukta = await newBackupKey("বাংলায\u09bc লেখা পাসওয়ার্ড");
    const file = await collect(encrypt(inPieces(Buffer.from("ok"), 9), nukta));
    expect((await read(file, "বাংলা\u09df লেখা পাসওয়ার্ড")).toString()).toBe("ok");
  });

  it("notices a cut anywhere, also exactly between two chunks", async () => {
    const sealed = await seal(randomBytes(2 * CHUNK_BYTES + 500));
    const sealedChunk = CHUNK_BYTES + 16;
    for (const end of [HEADER, HEADER + 5, HEADER + sealedChunk, HEADER + 2 * sealedChunk, sealed.length - 1, sealed.length - 200]) {
      await expect(read(sealed.subarray(0, end)), String(end)).rejects.toMatchObject({ code: "DAMAGED" });
    }
    await expect(read(sealed.subarray(0, HEADER - 1))).rejects.toMatchObject({ code: "NOT_A_BACKUP" });
  }, 30_000);

  it("notices any changed, added or swapped part", async () => {
    const sealed = await seal(randomBytes(3 * CHUNK_BYTES));
    const flip = (at: number) => {
      const copy = Buffer.from(sealed);
      copy[at] ^= 1;
      return copy;
    };
    // The one-time key in the header, then data and tags.
    for (const at of [HEADER - 1, HEADER, HEADER + CHUNK_BYTES, sealed.length - 1]) await expect(read(flip(at)), String(at)).rejects.toMatchObject({ code: "DAMAGED" });
    await expect(read(flip(0))).rejects.toMatchObject({ code: "NOT_A_BACKUP" });
    await expect(read(flip(8))).rejects.toMatchObject({ code: "NOT_A_BACKUP" });
    await expect(read(flip(10))).rejects.toMatchObject({ code: "WRONG_PASSWORD" }); // the salt
    await expect(read(Buffer.concat([sealed, Buffer.from("x")]))).rejects.toMatchObject({ code: "DAMAGED" });
    const size = CHUNK_BYTES + 16;
    const [head, one, two, rest] = [sealed.subarray(0, HEADER), sealed.subarray(HEADER, HEADER + size), sealed.subarray(HEADER + size, HEADER + 2 * size), sealed.subarray(HEADER + 2 * size)];
    await expect(read(Buffer.concat([head, two, one, rest]))).rejects.toMatchObject({ code: "DAMAGED" });
    await expect(read(Buffer.concat([head, one, rest]))).rejects.toMatchObject({ code: "DAMAGED" });
  }, 30_000);

  it("refuses files that are something else", async () => {
    await expect(read(Buffer.alloc(0))).rejects.toMatchObject({ code: "NOT_A_BACKUP" });
    await expect(read(randomBytes(5000))).rejects.toMatchObject({ code: "NOT_A_BACKUP" });
  });
});

describe("backup records", () => {
  it("come back whole however the stream is cut", async () => {
    const rows = [["১", null, 'a "b" \\ \n'], ["2", "", "[]"]];
    const stream = Buffer.concat([jsonRecord("T", { name: "User", columns: ["a", "b", "c"] }), await rowsRecord(rows), recordHead("D", 0), recordHead("D", 3000), randomBytes(3000)]);
    for (const size of [1, 7, 100_000]) {
      const got = [];
      for await (const r of readRecords(inPieces(stream, size))) got.push({ kind: r.kind, data: Buffer.from(r.data) });
      expect(got.map((r) => r.kind)).toEqual(["T", "R", "D", "D"]);
      expect(JSON.parse(await readRowsJson(got[1].data))).toEqual(rows);
      expect(got[3].data).toHaveLength(3000);
    }
    await expect(async () => {
      for await (const r of readRecords(inPieces(stream.subarray(0, -1), 500))) void r;
    }).rejects.toMatchObject({ code: "DAMAGED" });
  });
});
