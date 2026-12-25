import { decompressBzip2 } from "./bzip2.ts";

/**
 * What gets decoded. The pattern scan needs drop shape (ZDR) and correlation
 * (RHO) to tell hail, debris and animals from rain, though no view shows them.
 */
export const momentNames = ["REF", "VEL", "SW", "ZDR", "RHO"] as const;
export type MomentName = (typeof momentNames)[number];

/** The measurements a reader can choose from. */
export const shownMoments = [
  "REF",
  "VEL",
  "SW",
] as const satisfies readonly MomentName[];
export type ShownMoment = (typeof shownMoments)[number];

/**
 * One moment for a run of radials. Codes are what the radar recorded, one byte
 * per gate: 0 is below threshold, 1 is range folded, and anything else becomes
 * a physical value with `(code - offset) / scale`.
 */
export type MomentChunk = {
  codes: Uint8Array<ArrayBuffer>;
  firstGateKm: number;
  gateCount: number;
  gateSizeKm: number;
  offset: number;
  scale: number;
};

/** The radials from one record that belong to one antenna rotation. */
export type RadialChunk = {
  azimuths: Float32Array<ArrayBuffer>;
  elevationDegrees: number;
  elevationNumber: number;
  endsSweep: boolean;
  moments: Partial<Record<MomentName, MomentChunk>>;
  /** The speed, in m/s, where velocity wraps around. */
  nyquist: number;
  /** Radials in a full rotation: 720 in super resolution, else 360. */
  rowCount: number;
  site: null | RadarSite;
  startTime: number;
};

export type RadarSite = {
  antennaHeightKm: number;
  latitude: number;
  longitude: number;
};

const volumeHeaderLength = 24;
const recordSizeLength = 4;
const legacyMessageLength = 2432;
const messageHeaderLength = 28;

/**
 * Splits an archive file into its compressed records as the bytes arrive, so
 * the lowest sweep can be on screen long before the download finishes.
 */
export async function* splitRecords(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  let pending = new Uint8Array(1 << 18);
  let start = 0;
  let end = 0;
  let headerSkipped = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      if (end + value.length > pending.length) {
        const remaining = end - start;
        const target =
          remaining + value.length > pending.length
            ? new Uint8Array((remaining + value.length) * 2)
            : pending;
        target.set(pending.subarray(start, end));
        pending = target;
        start = 0;
        end = remaining;
      }
      pending.set(value, end);
      end += value.length;

      if (!headerSkipped) {
        if (end - start < volumeHeaderLength) continue;
        const magic = String.fromCharCode(...pending.subarray(0, 4));
        if (magic !== "AR2V") {
          throw new Error("This is not a Level II archive file");
        }
        start += volumeHeaderLength;
        headerSkipped = true;
      }

      while (end - start >= recordSizeLength) {
        // The last record in a volume has a negative size.
        const size = Math.abs(
          new DataView(pending.buffer, start, recordSizeLength).getInt32(0),
        );
        if (size === 0) throw new Error("Invalid Level II record size");
        if (end - start < recordSizeLength + size) break;
        start += recordSizeLength;
        yield pending.slice(start, start + size);
        start += size;
      }
    }
  } finally {
    // Stops the download when the caller has seen enough.
    await reader.cancel().catch(() => {});
  }
}
export type splitRecords = typeof splitRecords;

type ParsedRadial = {
  azimuth: number;
  blocks: Partial<Record<MomentName, number>>;
  elevation: number;
  elevationNumber: number;
  nyquist: number;
  rowCount: number;
  site: null | RadarSite;
  status: number;
  time: number;
};

/** Decompresses one record and pulls out its radials, grouped by sweep. */
export function decodeRecord(compressed: Uint8Array): RadialChunk[] {
  const bytes = decompressBzip2(compressed);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sweeps = new Map<number, ParsedRadial[]>();

  let position = 0;
  while (position + messageHeaderLength <= bytes.length) {
    const type = bytes[position + 15];
    if (type !== 31) {
      position += legacyMessageLength;
      continue;
    }

    const length = view.getUint16(position + 12) * 2 + 12;
    if (length <= messageHeaderLength) break;
    if (position + length > bytes.length) break;
    const radial = parseRadial(view, bytes, position + messageHeaderLength);
    const radials = sweeps.get(radial.elevationNumber);
    if (radials) radials.push(radial);
    else sweeps.set(radial.elevationNumber, [radial]);
    position += length;
  }

  return Array.from(sweeps.values(), (radials) =>
    toChunk(view, bytes, radials),
  );
}
export type decodeRecord = typeof decodeRecord;

function readName(bytes: Uint8Array, position: number) {
  return String.fromCharCode(
    bytes[position + 1],
    bytes[position + 2],
    bytes[position + 3],
  ).trim();
}

function parseRadial(
  view: DataView,
  bytes: Uint8Array,
  start: number,
): ParsedRadial {
  const radial: ParsedRadial = {
    azimuth: view.getFloat32(start + 12),
    blocks: {},
    elevation: view.getFloat32(start + 24),
    elevationNumber: bytes[start + 22],
    nyquist: 0,
    rowCount: bytes[start + 20] === 1 ? 720 : 360,
    site: null,
    status: bytes[start + 21],
    time:
      (view.getUint16(start + 8) - 1) * 86_400_000 + view.getUint32(start + 4),
  };

  const blockCount = view.getUint16(start + 30);
  for (let index = 0; index < blockCount; index++) {
    const pointer = view.getUint32(start + 32 + index * 4);
    if (pointer === 0) continue;
    const block = start + pointer;
    if (block + 28 > bytes.length) continue;
    const name = readName(bytes, block);

    if (name === "VOL") {
      radial.site = {
        antennaHeightKm:
          (view.getInt16(block + 16) + view.getUint16(block + 18)) / 1000,
        latitude: view.getFloat32(block + 8),
        longitude: view.getFloat32(block + 12),
      };
    } else if (name === "RAD") {
      radial.nyquist = view.getUint16(block + 16) / 100;
    } else if ((momentNames as readonly string[]).includes(name)) {
      radial.blocks[name as MomentName] = block;
    }
  }

  return radial;
}

function toChunk(
  view: DataView,
  bytes: Uint8Array,
  radials: ParsedRadial[],
): RadialChunk {
  const first = radials[0];
  const moments: RadialChunk["moments"] = {};

  for (const name of momentNames) {
    const source = radials.find((radial) => radial.blocks[name] !== undefined);
    const block = source?.blocks[name];
    if (block === undefined) continue;

    let gateCount = 0;
    for (const radial of radials) {
      const radialBlock = radial.blocks[name];
      if (radialBlock === undefined) continue;
      gateCount = Math.max(gateCount, view.getUint16(radialBlock + 8));
    }

    const wide = bytes[block + 19] === 16;
    const scale = view.getFloat32(block + 20) || 1;
    const offset = view.getFloat32(block + 24);
    // Two-byte moments use about 10 bits. Keep the 8 that matter on a screen.
    const shift = wide ? 2 : 0;
    const codes = new Uint8Array(radials.length * gateCount);

    for (const [row, radial] of radials.entries()) {
      const radialBlock = radial.blocks[name];
      if (radialBlock === undefined) continue;
      const gates = view.getUint16(radialBlock + 8);
      const data = radialBlock + 28;
      const target = row * gateCount;
      if (data + gates * (wide ? 2 : 1) > bytes.length) continue;

      if (!wide) {
        codes.set(bytes.subarray(data, data + gates), target);
        continue;
      }
      for (let gate = 0; gate < gates; gate++) {
        const raw = view.getUint16(data + gate * 2);
        codes[target + gate] =
          raw < 2 ? raw : Math.min(255, Math.max(2, raw >> shift));
      }
    }

    moments[name] = {
      codes,
      firstGateKm: view.getInt16(block + 10) / 1000,
      gateCount,
      gateSizeKm: view.getInt16(block + 12) / 1000,
      offset: offset / 2 ** shift,
      scale: scale / 2 ** shift,
    };
  }

  const elevations = radials
    .map((radial) => radial.elevation)
    .toSorted((left, right) => left - right);

  return {
    azimuths: Float32Array.from(radials, (radial) => radial.azimuth),
    elevationDegrees: elevations[elevations.length >> 1],
    elevationNumber: first.elevationNumber,
    endsSweep: radials.some(({ status }) => status === 2 || status === 4),
    moments,
    nyquist: first.nyquist,
    rowCount: first.rowCount,
    site: first.site,
    startTime: first.time,
  };
}
