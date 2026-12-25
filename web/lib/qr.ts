/**
 * A QR code of a short text such as an address, as rows of dark (true) and light modules. Bytes with error correction M,
 * so that a fold or a stamp does not spoil it. After ISO/IEC 18004; a library would bring far more than this.
 */
export function qrCode(text: string): boolean[][] {
  const data = new TextEncoder().encode(text);
  const version = versions.findIndex(([, blocks]) => blocks.reduce((sum, length) => sum + length, 0) >= data.length + 2) + 1;
  // Beyond version 9 the length takes two bytes
  if (version === 0) throw new Error(`${data.length} bytes are too many for this QR code`);
  const [errorBytes, blocks] = versions[version - 1]!;

  const bits = [bitsOf(0b0100, 4), bitsOf(data.length, 8), ...[...data].map((byte) => bitsOf(byte, 8)), "0000"].join("");
  const bytes = bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2));
  const capacity = blocks.reduce((sum, length) => sum + length, 0);
  for (let pad = 0xec; bytes.length < capacity; pad ^= 0xec ^ 0x11) bytes.push(pad);

  let from = 0;
  const words = blocks.map((length) => bytes.slice(from, (from += length)));
  const checks = words.map((block) => remainder(block, errorBytes));
  const sent = [...interleave(words), ...interleave(checks)].map((byte) => bitsOf(byte, 8)).join("");

  const size = 17 + 4 * version;
  const fixed = patterns(version, size);
  const candidates = masks.map((mask, number) => {
    const modules = fixed.map((row) => [...row]);
    // Pairs of columns from the right, up and down in turns; column 6 belongs to the timing pattern
    let at = 0;
    for (let right = size - 1, up = true; right > 0; right -= right === 8 ? 3 : 2, up = !up) {
      for (let step = 0; step < size; step++) {
        const y = up ? size - 1 - step : step;
        for (const x of [right, right - 1]) {
          if (fixed[y]![x] === undefined) modules[y]![x] = (sent[at++] === "1") !== mask(y, x);
        }
      }
    }
    writeFormat(modules, number, size);
    return modules as boolean[][];
  });
  return candidates.reduce((best, next) => (penalty(next) < penalty(best) ? next : best));
}

/** Error correction bytes per block, and the data bytes of each block, for the versions 1 to 9 with error correction M. */
const versions: [number, number[]][] = [
  [10, [16]],
  [16, [28]],
  [26, [44]],
  [18, [32, 32]],
  [24, [43, 43]],
  [16, [27, 27, 27, 27]],
  [18, [31, 31, 31, 31]],
  [22, [38, 38, 39, 39]],
  [22, [36, 36, 36, 37, 37]],
];

/** The middles of the small squares, in both directions */
const alignments = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]];

const masks: ((y: number, x: number) => boolean)[] = [
  (y, x) => (y + x) % 2 === 0,
  (y) => y % 2 === 0,
  (_, x) => x % 3 === 0,
  (y, x) => (y + x) % 3 === 0,
  (y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (y, x) => ((y * x) % 2) + ((y * x) % 3) === 0,
  (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2 === 0,
  (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2 === 0,
];

const bitsOf = (value: number, length: number) => value.toString(2).padStart(length, "0");

/** The first of each block, then the second of each. Later blocks may be longer. */
function interleave(blocks: number[][]): number[] {
  const longest = Math.max(...blocks.map(({ length }) => length));
  return Array.from({ length: longest }, (_, index) => blocks.flatMap((block) => (index < block.length ? [block[index]!] : []))).flat();
}

// Reed-Solomon over the field of 256 elements with the polynomial 0x11d
function times(a: number, b: number): number {
  let product = 0;
  for (; b > 0; b >>= 1, a = (a << 1) ^ (a & 0x80 ? 0x11d : 0)) if (b & 1) product ^= a;
  return product;
}

function remainder(data: number[], count: number): number[] {
  let generator = [1];
  for (let index = 0, root = 1; index < count; index++, root = times(root, 2)) {
    const shifted = [...generator, 0];
    generator = shifted.map((value, at) => value ^ (at > 0 ? times(generator[at - 1]!, root) : 0));
  }
  const rest = [...data, ...Array<number>(count).fill(0)];
  for (let index = 0; index < data.length; index++) {
    const lead = rest[index]!;
    generator.forEach((value, at) => (rest[index + at]! ^= times(value, lead)));
  }
  return rest.slice(data.length);
}

/** Everything that is in the same place whatever the text; undefined where the text goes. */
function patterns(version: number, size: number): (boolean | undefined)[][] {
  const modules: (boolean | undefined)[][] = Array.from({ length: size }, () => Array<boolean | undefined>(size).fill(undefined));
  const set = (y: number, x: number, dark: boolean) => {
    if (y >= 0 && x >= 0 && y < size && x < size) modules[y]![x] = dark;
  };
  for (const [top, left] of [[0, 0], [0, size - 7], [size - 7, 0]] as const) {
    for (let y = -1; y < 8; y++) {
      for (let x = -1; x < 8; x++) {
        const ring = Math.max(Math.abs(y - 3), Math.abs(x - 3));
        set(top + y, left + x, ring !== 2 && ring !== 4);
      }
    }
  }
  const middles = alignments[version - 1]!;
  for (const y of middles) {
    for (const x of middles) {
      // Not over the three large squares
      if (modules[y]![x] !== undefined) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(y + dy, x + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1);
    }
  }
  for (let at = 8; at < size - 8; at++) {
    set(6, at, at % 2 === 0);
    set(at, 6, at % 2 === 0);
  }
  if (version >= 7) {
    const bits = (version << 12) | checkBits(version, 0x1f25, 12);
    for (let at = 0; at < 18; at++) {
      const dark = ((bits >> at) & 1) === 1;
      set(Math.floor(at / 3), size - 11 + (at % 3), dark);
      set(size - 11 + (at % 3), Math.floor(at / 3), dark);
    }
  }
  // Kept free for the format, which depends on the mask
  writeFormat(modules, 0, size);
  return modules;
}

function writeFormat(modules: (boolean | undefined)[][], mask: number, size: number) {
  // Error correction M is 00, so the mask is all there is to say
  const bits = ((mask << 10) | checkBits(mask, 0x537, 10)) ^ 0x5412;
  for (let at = 0; at < 15; at++) {
    const dark = ((bits >> at) & 1) === 1;
    // Around the square at the top left, past the timing pattern
    const down = at < 6 ? at : at < 8 ? at + 1 : size - 15 + at;
    const across = at < 8 ? size - 1 - at : at === 8 ? 7 : 14 - at;
    modules[down]![8] = dark;
    modules[8]![across] = dark;
  }
  modules[size - 8]![8] = true;
}

function checkBits(value: number, polynomial: number, length: number): number {
  let rest = value << length;
  for (let bit = 31; bit >= length; bit--) if ((rest >>> bit) & 1) rest ^= polynomial << (bit - length);
  return rest;
}

/** How hard a code is to read: the lowest one wins. */
function penalty(modules: boolean[][]): number {
  const size = modules.length;
  const lines = [...modules, ...modules.map((_, x) => modules.map((row) => row[x]!))].map((line) => line.map(Number).join(""));
  let score = 0;
  for (const line of lines) {
    for (const [run] of line.matchAll(/0{5,}|1{5,}/g)) score += run.length - 2;
    // Overlapping ones count too
    score += 40 * [...line.matchAll(/(?=10111010000|00001011101)/g)].length;
  }
  for (let y = 1; y < size; y++) {
    for (let x = 1; x < size; x++) {
      const dark = modules[y]![x];
      if (dark === modules[y - 1]![x] && dark === modules[y]![x - 1] && dark === modules[y - 1]![x - 1]) score += 3;
    }
  }
  const share = modules.flat().filter(Boolean).length / size ** 2;
  return score + 10 * Math.floor(Math.abs(share * 100 - 50) / 5);
}
