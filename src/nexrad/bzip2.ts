/**
 * A bzip2 decoder for Level II records.
 *
 * Every record in an archive file is its own small bzip2 stream, so records can
 * be decoded independently and in parallel. This runs unchanged in a browser
 * worker and in Node.
 */

const blockMagicHigh = 0x314159;
const blockMagicLow = 0x265359;
const endMagicHigh = 0x177245;
const endMagicLow = 0x385090;
const fastBits = 10;
const maxCodeLength = 20;
const groupSize = 50;

type HuffmanTable = {
  base: Int32Array;
  fast: Uint16Array;
  limit: Int32Array;
  symbols: Uint16Array;
};

export function decompressBzip2(input: Uint8Array): Uint8Array {
  let position = 0;
  let bitBuffer = 0;
  let bitCount = 0;

  function readBits(count: number) {
    while (bitCount < count) {
      if (position >= input.length) throw new Error("Truncated bzip2 stream");
      bitBuffer = (bitBuffer << 8) | input[position++];
      bitCount += 8;
    }
    bitCount -= count;
    return (bitBuffer >>> bitCount) & ((1 << count) - 1);
  }

  if (readBits(24) !== 0x425a68) throw new Error("Not a bzip2 stream");
  const level = readBits(8) - 48;
  if (level < 1 || level > 9) throw new Error("Invalid bzip2 block size");

  const maxBlockLength = level * 100_000;
  const transform = new Uint32Array(maxBlockLength);
  const byteCounts = new Uint32Array(256);
  const symbolMap = new Uint8Array(256);
  const selectors = new Uint8Array(32_768);
  let output = new Uint8Array(Math.max(input.length * 8, 1 << 16));
  let outputLength = 0;

  while (true) {
    const magicHigh = readBits(24);
    const magicLow = readBits(24);
    if (magicHigh === endMagicHigh && magicLow === endMagicLow) break;
    if (magicHigh !== blockMagicHigh || magicLow !== blockMagicLow) {
      throw new Error("Invalid bzip2 block");
    }

    readBits(16); // The checksum, in two halves. S3 already guards integrity.
    readBits(16);
    if (readBits(1)) throw new Error("Randomized bzip2 blocks are unsupported");
    const origin = readBits(24);

    // The bytes this block uses.
    const usedGroups = readBits(16);
    let symbolCount = 0;
    for (let group = 0; group < 16; group++) {
      if (!(usedGroups & (0x8000 >>> group))) continue;
      const used = readBits(16);
      for (let bit = 0; bit < 16; bit++) {
        if (used & (0x8000 >>> bit))
          symbolMap[symbolCount++] = group * 16 + bit;
      }
    }

    const tableCount = readBits(3);
    const selectorCount = readBits(15);
    if (tableCount < 2 || tableCount > 6 || selectorCount === 0) {
      throw new Error("Invalid bzip2 tables");
    }

    const tableOrder = Uint8Array.from({ length: tableCount }, (_, i) => i);
    for (let i = 0; i < selectorCount; i++) {
      let index = 0;
      while (readBits(1)) index++;
      if (index >= tableCount) throw new Error("Invalid bzip2 selector");
      const table = tableOrder[index];
      tableOrder.copyWithin(1, 0, index);
      tableOrder[0] = table;
      selectors[i] = table;
    }

    const alphabetSize = symbolCount + 2;
    const tables: HuffmanTable[] = [];
    for (let table = 0; table < tableCount; table++) {
      const lengths = new Uint8Array(alphabetSize);
      let length = readBits(5);
      for (let symbol = 0; symbol < alphabetSize; symbol++) {
        while (readBits(1)) length += readBits(1) ? -1 : 1;
        if (length < 1 || length > maxCodeLength) {
          throw new Error("Invalid bzip2 code length");
        }
        lengths[symbol] = length;
      }
      tables.push(buildTable(lengths));
    }

    // Huffman, run-length and move-to-front decoding.
    byteCounts.fill(0);
    const endOfBlock = symbolCount + 1;
    let blockLength = 0;
    let runLength = 0;
    let runWeight = 1;
    let selectorIndex = 0;
    let groupRemaining = 0;
    let table = tables[0];

    while (true) {
      if (groupRemaining === 0) {
        if (selectorIndex >= selectorCount) {
          throw new Error("Invalid bzip2 block length");
        }
        table = tables[selectors[selectorIndex++]];
        groupRemaining = groupSize;
      }
      groupRemaining--;

      while (bitCount <= 24) {
        // Zero padding past the end is harmless: codes are checked below.
        bitBuffer = (bitBuffer << 8) | (input[position++] ?? 0);
        bitCount += 8;
      }

      let symbol: number;
      const entry =
        table.fast[
          (bitBuffer >>> (bitCount - fastBits)) & ((1 << fastBits) - 1)
        ];
      if (entry !== 0) {
        bitCount -= entry & 31;
        symbol = entry >>> 5;
      } else {
        let length = fastBits + 1;
        let code = 0;
        for (; length <= maxCodeLength; length++) {
          code = (bitBuffer >>> (bitCount - length)) & ((1 << length) - 1);
          if (code <= table.limit[length]) break;
        }
        if (length > maxCodeLength) throw new Error("Invalid bzip2 code");
        bitCount -= length;
        symbol = table.symbols[code - table.base[length]];
      }

      if (symbol <= 1) {
        runLength += runWeight << symbol;
        runWeight <<= 1;
        if (runLength > maxBlockLength) throw new Error("Invalid bzip2 run");
        continue;
      }

      if (runLength > 0) {
        const byte = symbolMap[0];
        if (blockLength + runLength > maxBlockLength) {
          throw new Error("Invalid bzip2 run");
        }
        transform.fill(byte, blockLength, blockLength + runLength);
        byteCounts[byte] += runLength;
        blockLength += runLength;
        runLength = 0;
      }
      runWeight = 1;
      if (symbol === endOfBlock) break;
      if (blockLength >= maxBlockLength || position > input.length + 4) {
        throw new Error("Invalid bzip2 block length");
      }

      const index = symbol - 1;
      const byte = symbolMap[index];
      for (let i = index; i > 0; i--) symbolMap[i] = symbolMap[i - 1];
      symbolMap[0] = byte;
      byteCounts[byte]++;
      transform[blockLength++] = byte;
    }

    if (origin >= blockLength) throw new Error("Invalid bzip2 origin");

    // Undo the Burrows-Wheeler transform.
    let total = 0;
    for (let byte = 0; byte < 256; byte++) {
      const count = byteCounts[byte];
      byteCounts[byte] = total;
      total += count;
    }
    for (let i = 0; i < blockLength; i++) {
      transform[byteCounts[transform[i] & 0xff]++] |= i << 8;
    }

    // Undo the initial run-length encoding: four equal bytes, then a count.
    let cursor = transform[origin] >>> 8;
    let previous = -1;
    let repeats = 0;
    for (let i = 0; i < blockLength; i++) {
      const packed = transform[cursor];
      const byte = packed & 0xff;
      cursor = packed >>> 8;

      if (outputLength + 256 > output.length) {
        const larger = new Uint8Array(output.length * 2);
        larger.set(output);
        output = larger;
      }

      if (repeats === 4) {
        output.fill(previous, outputLength, outputLength + byte);
        outputLength += byte;
        repeats = 0;
        previous = -1;
        continue;
      }
      repeats = byte === previous ? repeats + 1 : 1;
      previous = byte;
      output[outputLength++] = byte;
    }
  }

  return output.subarray(0, outputLength);
}
export type decompressBzip2 = typeof decompressBzip2;

function buildTable(lengths: Uint8Array): HuffmanTable {
  const symbols = new Uint16Array(lengths.length);
  const limit = new Int32Array(maxCodeLength + 1).fill(-1);
  const base = new Int32Array(maxCodeLength + 1);
  const fast = new Uint16Array(1 << fastBits);
  let code = 0;
  let index = 0;

  for (let length = 1; length <= maxCodeLength; length++) {
    base[length] = code - index;
    for (let symbol = 0; symbol < lengths.length; symbol++) {
      if (lengths[symbol] !== length) continue;
      symbols[index++] = symbol;
      if (length <= fastBits) {
        const start = code << (fastBits - length);
        fast.fill(
          (symbol << 5) | length,
          start,
          start + (1 << (fastBits - length)),
        );
      }
      code++;
    }
    limit[length] = code - 1;
    code <<= 1;
  }

  return { base, fast, limit, symbols };
}
