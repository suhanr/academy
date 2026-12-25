import { createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes, scrypt, type KeyObject } from "node:crypto";
import { BackupError } from "./errors";

// A backup is encrypted to a public key; the private key exists only while someone types the
// backup password. So the server can write backups every night and still cannot read one.
//
//   header   magic (8) | version (1) | scrypt salt (16) | public key (32) | one-time public key (32)
//   chunks   AES-256-GCM of up to 64 KiB each, every one followed by its 16-byte tag
//
// The file key comes from X25519 (one-time key, public key) through HKDF-SHA256 over the whole
// header, so a changed header gives a wrong key. A chunk's nonce is its number and a "this is the
// last one" flag: chunks cannot be swapped, dropped or cut off without the next check failing.
const MAGIC = Buffer.from("SHIKHIBK");
const VERSION = 1;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const HEADER_BYTES = MAGIC.length + 1 + SALT_BYTES + 2 * KEY_BYTES;
export const CHUNK_BYTES = 64 * 1024;
const TAG_BYTES = 16;
// 128 MB and under a second: only when the password is set and when a backup is opened. (Tests, like
// those of the login password, take a cheap setting.)
const SCRYPT = { N: process.env.NODE_ENV === "test" ? 2 ** 10 : 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

/** What the database keeps: enough to encrypt, useless for reading. */
export type BackupKey = { salt: Buffer; publicKey: Buffer };

// X25519 keys in the DER wrapping Node's crypto takes (RFC 8410): a fixed prefix, then the 32 bytes.
const PRIVATE_PREFIX = Buffer.from("302e020100300506032b656e04220420", "hex");
const PUBLIC_PREFIX = Buffer.from("302a300506032b656e032100", "hex");
const publicKeyObject = (raw: Buffer) => createPublicKey({ key: Buffer.concat([PUBLIC_PREFIX, raw]), format: "der", type: "spki" });
/** The 32 bytes of a public key, or of the one that belongs to a private key. */
const rawPublicKey = (key: KeyObject) => (key.type === "private" ? createPublicKey(key) : key).export({ format: "der", type: "spki" }).subarray(-KEY_BYTES);

/**
 * The password as it is used: read off paper and typed again it must still open the backup. The same
 * Bangla word can be typed as different code points (NFC), and phones add a space after a word.
 */
export function plainPassword(typed: string): string {
  return typed.normalize("NFC").trim().replace(/\s+/g, " ");
}

async function derivePrivateKey(password: string, salt: Buffer): Promise<KeyObject> {
  const seed = await new Promise<Buffer>((resolve, reject) =>
    scrypt(plainPassword(password), salt, KEY_BYTES, SCRYPT, (e, key) => (e ? reject(e) : resolve(key))),
  );
  return createPrivateKey({ key: Buffer.concat([PRIVATE_PREFIX, seed]), format: "der", type: "pkcs8" });
}

/** The public half for a new backup password. The private half is forgotten right here. */
export async function newBackupKey(password: string): Promise<BackupKey> {
  const salt = randomBytes(SALT_BYTES);
  return { salt, publicKey: rawPublicKey(await derivePrivateKey(password, salt)) };
}

function fileKey(privateKey: KeyObject, publicKey: KeyObject, header: Buffer): Buffer {
  return Buffer.from(hkdfSync("sha256", diffieHellman({ privateKey, publicKey }), Buffer.alloc(0), header, KEY_BYTES));
}

function nonce(chunk: number, last: boolean): Buffer {
  const iv = Buffer.alloc(12);
  iv.writeUInt32BE(chunk, 7);
  iv[11] = last ? 1 : 0;
  return iv;
}

/**
 * Cuts a stream into pieces of exactly `size` bytes; the final piece may be shorter, or empty. All
 * pieces share one buffer, so use a piece before asking for the next.
 */
async function* pieces(source: AsyncIterable<Buffer>, size: number): AsyncGenerator<{ piece: Buffer; last: boolean }> {
  const piece = Buffer.allocUnsafe(size);
  let filled = 0;
  for await (const part of source) {
    let at = 0;
    while (at < part.length) {
      // A full piece goes out only when more follows: the final one must be known as the final one.
      if (filled === size) {
        yield { piece, last: false };
        filled = 0;
      }
      const copied = part.copy(piece, filled, at);
      filled += copied;
      at += copied;
    }
  }
  yield { piece: piece.subarray(0, filled), last: true };
}

export async function* encrypt(plain: AsyncIterable<Buffer>, key: BackupKey): AsyncGenerator<Buffer> {
  const oneTime = generateKeyPairSync("x25519");
  const header = Buffer.concat([MAGIC, Buffer.from([VERSION]), key.salt, key.publicKey, rawPublicKey(oneTime.publicKey)]);
  const secret = fileKey(oneTime.privateKey, publicKeyObject(key.publicKey), header);
  yield header;
  let chunk = 0;
  for await (const { piece, last } of pieces(plain, CHUNK_BYTES)) {
    const cipher = createCipheriv("aes-256-gcm", secret, nonce(chunk++, last));
    yield cipher.update(piece);
    cipher.final();
    yield cipher.getAuthTag();
  }
}

async function* withHeader(source: AsyncIterable<Buffer>, onHeader: (header: Buffer) => Promise<void>): AsyncGenerator<Buffer> {
  let start: Buffer | null = Buffer.alloc(0);
  for await (const part of source) {
    if (start === null) {
      yield part;
      continue;
    }
    start = Buffer.concat([start, part]);
    if (start.length < HEADER_BYTES) continue;
    await onHeader(start.subarray(0, HEADER_BYTES));
    yield start.subarray(HEADER_BYTES);
    start = null;
  }
  if (start !== null) throw new BackupError("NOT_A_BACKUP");
}

/** The content of a backup file. Throws WRONG_PASSWORD, NOT_A_BACKUP or DAMAGED. */
export async function* decrypt(source: AsyncIterable<Buffer>, password: string): AsyncGenerator<Buffer> {
  let secret: Buffer = Buffer.alloc(0);
  const body = withHeader(source, async (header) => {
    if (!header.subarray(0, MAGIC.length).equals(MAGIC) || header[MAGIC.length] !== VERSION) throw new BackupError("NOT_A_BACKUP");
    const saltAt = MAGIC.length + 1;
    const keyAt = saltAt + SALT_BYTES;
    const privateKey = await derivePrivateKey(password, header.subarray(saltAt, keyAt));
    if (!rawPublicKey(privateKey).equals(header.subarray(keyAt, keyAt + KEY_BYTES))) throw new BackupError("WRONG_PASSWORD");
    try {
      secret = fileKey(privateKey, publicKeyObject(header.subarray(keyAt + KEY_BYTES)), header);
    } catch {
      throw new BackupError("DAMAGED");
    }
  });
  let chunk = 0;
  for await (const { piece, last } of pieces(body, CHUNK_BYTES + TAG_BYTES)) {
    if (piece.length < TAG_BYTES) throw new BackupError("DAMAGED");
    const decipher = createDecipheriv("aes-256-gcm", secret, nonce(chunk++, last), { authTagLength: TAG_BYTES });
    decipher.setAuthTag(piece.subarray(-TAG_BYTES));
    const plain = decipher.update(piece.subarray(0, -TAG_BYTES));
    try {
      decipher.final(); // checks the tag; before that `plain` must not be trusted
    } catch {
      throw new BackupError("DAMAGED");
    }
    yield plain;
  }
}
