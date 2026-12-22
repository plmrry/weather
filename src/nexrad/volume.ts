import type {
  MomentChunk,
  MomentName,
  RadarSite,
  RadialChunk,
} from "./records.ts";

export type SweepMoment = {
  /** Row-major: `rowCount` radials clockwise from north, `gateCount` each. */
  codes: Uint8Array<ArrayBuffer>;
} & Omit<MomentChunk, "codes">;

export type Sweep = {
  complete: boolean;
  elevationDegrees: number;
  elevationNumber: number;
  /** Which rows have arrived. */
  filled: Uint8Array;
  moments: Partial<Record<MomentName, SweepMoment>>;
  nyquist: number;
  rowCount: number;
  startTime: number;
};

/** Sweeps closer together than this are the same tilt, scanned twice. */
const sameTiltDegrees = 0.15;

/** A volume scan that fills in as its records are decoded. */
export class Volume {
  site: null | RadarSite = null;
  readonly sweeps = new Map<number, Sweep>();

  add(chunk: RadialChunk) {
    this.site ??= chunk.site;
    let sweep = this.sweeps.get(chunk.elevationNumber);
    if (!sweep) {
      sweep = {
        complete: false,
        elevationDegrees: chunk.elevationDegrees,
        elevationNumber: chunk.elevationNumber,
        filled: new Uint8Array(chunk.rowCount),
        moments: {},
        nyquist: chunk.nyquist,
        rowCount: chunk.rowCount,
        startTime: chunk.startTime,
      };
      this.sweeps.set(chunk.elevationNumber, sweep);
    }

    const rows = Array.from(
      chunk.azimuths,
      (azimuth) =>
        Math.floor((azimuth / 360) * chunk.rowCount) % chunk.rowCount,
    );

    for (const name of Object.keys(chunk.moments) as MomentName[]) {
      const source = chunk.moments[name];
      if (!source) continue;
      let target = sweep.moments[name];
      if (!target || target.gateCount < source.gateCount) {
        target = growMoment(target, source, sweep.rowCount);
        sweep.moments[name] = target;
      }
      for (const [index, row] of rows.entries()) {
        const start = index * source.gateCount;
        target.codes.set(
          source.codes.subarray(start, start + source.gateCount),
          row * target.gateCount,
        );
      }
    }

    for (const row of rows) sweep.filled[row] = 1;
    if (chunk.endsSweep) {
      fillSkippedRows(sweep);
      sweep.complete = true;
    }
    return sweep;
  }

  /**
   * The distinct tilts that carry a moment, lowest first. Radars revisit the
   * low tilts during a volume, and scan them twice to measure both far away
   * and fast; the first sweep with the moment stands for the tilt.
   */
  tilts(moment: MomentName): Sweep[] {
    const tilts: Sweep[] = [];
    const ordered = Array.from(this.sweeps.values()).toSorted(
      (left, right) => left.elevationNumber - right.elevationNumber,
    );
    for (const sweep of ordered) {
      if (!sweep.moments[moment]) continue;
      const seen = tilts.some(
        (tilt) =>
          Math.abs(tilt.elevationDegrees - sweep.elevationDegrees) <
          sameTiltDegrees,
      );
      if (!seen) tilts.push(sweep);
    }
    return tilts.toSorted(
      (left, right) => left.elevationDegrees - right.elevationDegrees,
    );
  }
}

function growMoment(
  current: SweepMoment | undefined,
  source: MomentChunk,
  rowCount: number,
): SweepMoment {
  const { codes: _, ...layout } = source;
  const codes = new Uint8Array(rowCount * source.gateCount);
  if (current) {
    for (let row = 0; row < rowCount; row++) {
      const start = row * current.gateCount;
      codes.set(
        current.codes.subarray(start, start + current.gateCount),
        row * source.gateCount,
      );
    }
  }
  return { ...layout, codes };
}

/**
 * The antenna never samples on exact half degrees, so now and then two radials
 * share a row and the next row is empty. Repeat a neighbour rather than draw a
 * black spoke that isn't in the data. Wider gaps are real and stay empty.
 */
function fillSkippedRows(sweep: Sweep) {
  const { filled, rowCount } = sweep;
  for (let row = 0; row < rowCount; row++) {
    if (filled[row]) continue;
    const before = (row + rowCount - 1) % rowCount;
    const after = (row + 1) % rowCount;
    if (filled[before] !== 1 || filled[after] !== 1) continue;
    for (const moment of Object.values(sweep.moments)) {
      moment.codes.copyWithin(
        row * moment.gateCount,
        before * moment.gateCount,
        (before + 1) * moment.gateCount,
      );
    }
    filled[row] = 2;
  }
}

/** A physical value for a stored code, or null when the gate has no signal. */
export function toValue(moment: MomentChunk | SweepMoment, code: number) {
  return code < 2 ? null : (code - moment.offset) / moment.scale;
}
export type toValue = typeof toValue;
