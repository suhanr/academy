// A small QR code encoder (ISO/IEC 18004) for the pairing address: byte mode, error correction
// level M, versions 1 to 20. Level M survives about 15% damage, plenty for a screen.

// Per version (index 0 is unused): error correction codewords in each block, and the number of blocks.
const ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
const MAX_VERSION = 20;

export type QrMatrix = { size: number; dark: (x: number, y: number) => boolean };

// ---- error correction (Reed-Solomon over GF(256), polynomial 0x11d) ----

function multiply(a: number, b: number): number {
  let product = 0;
  for (let i = 7; i >= 0; i--) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    product ^= ((b >>> i) & 1) * a;
  }
  return product;
}

/** The `degree` error correction codewords that belong to `data`. */
export function reedSolomon(data: readonly number[], degree: number): number[] {
  // The generator polynomial (x - 1)(x - 2)(x - 4)..., without its leading 1.
  const divisor: number[] = [...Array<number>(degree - 1).fill(0), 1];
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) divisor[j] = multiply(divisor[j], root) ^ (divisor[j + 1] ?? 0);
    root = multiply(root, 2);
  }
  const rest = Array<number>(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ (rest.shift() as number);
    rest.push(0);
    for (let i = 0; i < degree; i++) rest[i] ^= multiply(divisor[i], factor);
  }
  return rest;
}

// ---- sizes ----

/** Modules left for data and error correction once the fixed patterns are drawn, in whole bytes. */
function totalCodewords(version: number): number {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    bits -= (25 * align - 10) * align - 55;
    if (version >= 7) bits -= 36;
  }
  return Math.floor(bits / 8);
}

function dataCodewords(version: number): number {
  return totalCodewords(version) - ECC_PER_BLOCK[version] * BLOCKS[version];
}

function alignmentCentres(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const centres = [6];
  for (let i = count - 1, at = version * 4 + 10; i > 0; i--, at -= step) centres.splice(1, 0, at);
  return centres;
}

// ---- the text as codewords ----

function encodeText(bytes: Uint8Array): { version: number; data: number[] } {
  const lengthBits = (version: number) => (version < 10 ? 8 : 16);
  let version = 1;
  while (version <= MAX_VERSION && 4 + lengthBits(version) + bytes.length * 8 > dataCodewords(version) * 8) version++;
  if (version > MAX_VERSION) throw new Error("text is too long for a QR code");

  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4); // byte mode
  push(bytes.length, lengthBits(version));
  for (const byte of bytes) push(byte, 8);
  const capacity = dataCodewords(version) * 8;
  push(0, Math.min(4, capacity - bits.length)); // terminator
  push(0, (8 - (bits.length % 8)) % 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
  for (let pad = 0xec; data.length < capacity / 8; pad ^= 0xec ^ 0x11) data.push(pad);
  return { version, data };
}

/** Splits the data into blocks, adds error correction to each and interleaves them. */
function interleave(version: number, data: number[]): number[] {
  const blockCount = BLOCKS[version];
  const shortLength = Math.floor(data.length / blockCount);
  const longBlocks = data.length % blockCount;
  const blocks: number[][] = [];
  for (let i = 0, at = 0; i < blockCount; i++) {
    const length = shortLength + (i < blockCount - longBlocks ? 0 : 1);
    blocks.push(data.slice(at, at + length));
    at += length;
  }
  const ecc = blocks.map((block) => reedSolomon(block, ECC_PER_BLOCK[version]));
  const out: number[] = [];
  for (let i = 0; i <= shortLength; i++) for (const block of blocks) if (i < block.length) out.push(block[i]);
  for (let i = 0; i < ECC_PER_BLOCK[version]; i++) for (const block of ecc) out.push(block[i]);
  return out;
}

// ---- the grid ----

const MASKS: ReadonlyArray<(x: number, y: number) => boolean> = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** The 15 format bits for level M and a mask (BCH code, then the fixed XOR pattern). */
export function formatBits(mask: number): number {
  const data = (0b00 << 3) | mask;
  let rest = data;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
  return ((data << 10) | rest) ^ 0x5412;
}

/** The 18 version bits (only versions 7 and up carry them). */
export function versionBits(version: number): number {
  let rest = version;
  for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
  return (version << 12) | rest;
}

class Grid {
  readonly size: number;
  private readonly modules: Uint8Array;
  private readonly fixed: Uint8Array;

  constructor(readonly version: number) {
    this.size = version * 4 + 17;
    this.modules = new Uint8Array(this.size * this.size);
    this.fixed = new Uint8Array(this.size * this.size);
  }

  get(x: number, y: number): boolean {
    return this.modules[y * this.size + x] === 1;
  }

  private setFixed(x: number, y: number, dark: boolean): void {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    this.modules[y * this.size + x] = dark ? 1 : 0;
    this.fixed[y * this.size + x] = 1;
  }

  drawPatterns(): void {
    const { size, version } = this;
    for (let i = 0; i < size; i++) {
      this.setFixed(6, i, i % 2 === 0);
      this.setFixed(i, 6, i % 2 === 0);
    }
    // The three corner squares, each with its light border.
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const ring = Math.max(Math.abs(dx), Math.abs(dy));
          this.setFixed(cx + dx, cy + dy, ring !== 2 && ring !== 4);
        }
      }
    }
    const centres = alignmentCentres(version);
    const last = centres.length - 1;
    centres.forEach((cx, i) =>
      centres.forEach((cy, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) this.setFixed(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }),
    );
    this.drawFormat(0);
    if (version >= 7) {
      const bits = versionBits(version);
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        this.setFixed(a, b, dark);
        this.setFixed(b, a, dark);
      }
    }
  }

  drawFormat(mask: number): void {
    const { size } = this;
    const bits = formatBits(mask);
    const bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) this.setFixed(8, i, bit(i));
    this.setFixed(8, 7, bit(6));
    this.setFixed(8, 8, bit(7));
    this.setFixed(7, 8, bit(8));
    for (let i = 9; i < 15; i++) this.setFixed(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) this.setFixed(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) this.setFixed(8, size - 15 + i, bit(i));
    this.setFixed(8, size - 8, true);
  }

  /** Lays the codewords in the zigzag that starts at the bottom right. */
  drawData(codewords: number[]): void {
    let i = 0;
    for (let right = this.size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5; // the vertical timing line takes a whole column
      for (let step = 0; step < this.size; step++) {
        const upwards = ((right + 1) & 2) === 0;
        const y = upwards ? this.size - 1 - step : step;
        for (const x of [right, right - 1]) {
          if (this.fixed[y * this.size + x] || i >= codewords.length * 8) continue;
          this.modules[y * this.size + x] = (codewords[i >>> 3] >>> (7 - (i & 7))) & 1;
          i++;
        }
      }
    }
  }

  /** XOR, so calling it twice undoes it. */
  applyMask(mask: number): void {
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        if (!this.fixed[y * this.size + x] && MASKS[mask](x, y)) this.modules[y * this.size + x] ^= 1;
      }
    }
  }

  /** How hard the pattern would be to scan (the four rules of the standard); lower is better. */
  penalty(): number {
    const { size } = this;
    let score = 0;
    let darkCount = 0;
    const finder = [1, 0, 1, 1, 1, 0, 1];
    for (const flip of [false, true]) {
      const at = (i: number, j: number) => (i < 0 || i >= size ? 0 : this.modules[flip ? i * size + j : j * size + i]);
      for (let j = 0; j < size; j++) {
        let run = 1;
        for (let i = 1; i <= size; i++) {
          if (i < size && at(i, j) === at(i - 1, j)) {
            run++;
            continue;
          }
          if (run >= 5) score += run - 2;
          run = 1;
        }
        // A corner-square look-alike with four light modules on one side (off the edge counts as light).
        for (let i = 0; i + 7 <= size; i++) {
          if (!finder.every((v, k) => at(i + k, j) === v)) continue;
          if ([1, 2, 3, 4].every((k) => at(i - k, j) === 0)) score += 40;
          if ([7, 8, 9, 10].every((k) => at(i + k, j) === 0)) score += 40;
        }
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        darkCount += this.modules[y * size + x];
        if (x + 1 < size && y + 1 < size && this.get(x, y) === this.get(x + 1, y) && this.get(x, y) === this.get(x, y + 1) && this.get(x, y) === this.get(x + 1, y + 1)) score += 3;
      }
    }
    return score + Math.floor(Math.abs(darkCount * 20 - size * size * 10) / (size * size)) * 10;
  }
}

export function encodeQr(text: string): QrMatrix {
  const { version, data } = encodeText(Buffer.from(text, "utf8"));
  const grid = new Grid(version);
  grid.drawPatterns();
  grid.drawData(interleave(version, data));
  let best = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < MASKS.length; mask++) {
    grid.applyMask(mask);
    grid.drawFormat(mask);
    const score = grid.penalty();
    if (score < bestScore) {
      best = mask;
      bestScore = score;
    }
    grid.applyMask(mask);
  }
  grid.applyMask(best);
  grid.drawFormat(best);
  return { size: grid.size, dark: (x, y) => grid.get(x, y) };
}

/** The code as one SVG path in a square of `size` units, with the light border scanners need. */
export function qrPath(text: string): { size: number; path: string } {
  const border = 4;
  const { size, dark } = encodeQr(text);
  let path = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!dark(x, y)) continue;
      let width = 1;
      while (x + width < size && dark(x + width, y)) width++;
      path += `M${x + border} ${y + border}h${width}v1h-${width}z`;
      x += width - 1;
    }
  }
  return { size: size + border * 2, path };
}
