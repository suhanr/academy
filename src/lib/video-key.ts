// The stream never hands out a video's AES key as it is: the holder of a playback grant gets the
// key XOR a pad made from the grant's token, and our player takes the pad off again. Downloaders
// that simply fetch the key named in the playlist end up with a wrong one. Runs in both places.

async function pad(token: string): Promise<Uint8Array> {
  const bytes = (s: string) => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey("raw", bytes(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes("video-key")));
}

/** Puts the pad on, or takes it off: it is its own inverse. */
export async function maskKey(key: Uint8Array, token: string): Promise<Uint8Array<ArrayBuffer>> {
  const p = await pad(token);
  return Uint8Array.from(key, (b, i) => b ^ p[i % p.length]!);
}
