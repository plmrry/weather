import { blur2 } from "d3";
import type { Volume } from "./volume.ts";
import { locateGate } from "./geometry.ts";
import { toValue } from "./volume.ts";

/** Cells along each side. The radius sets how much ground a cell covers. */
export const gridSize = 200;
const floorDbz = -10;

/** A square map of the lowest tilt, row-major from the north-west corner. */
export type WeatherGrid = {
  cellKm: number;
  timestamp: number;
  values: Float32Array;
};

/** Kilometres per hour, east and north. */
export type Motion = { east: number; north: number };

/**
 * Averages the raw gates of the lowest tilt onto an even grid, which is what
 * contouring needs. Echoes that don't look like weather, such as birds and
 * hillsides, are left out: their correlation is too low.
 */
export function toWeatherGrid(
  volume: Volume,
  options: { radiusKm: number; timestamp: number },
): WeatherGrid {
  const { radiusKm, timestamp } = options;
  const cellKm = (2 * radiusKm) / gridSize;
  const sums = new Float64Array(gridSize * gridSize);
  const counts = new Uint32Array(gridSize * gridSize);
  const sweep = volume.tilts("REF")[0];
  const reflectivity = sweep?.moments.REF;

  if (sweep && reflectivity) {
    const correlation = sweep.moments.RHO;
    const { codes, firstGateKm, gateCount, gateSizeKm } = reflectivity;
    for (let gate = 0; gate < gateCount; gate++) {
      const rangeKm = firstGateKm + gate * gateSizeKm;
      const { groundKm } = locateGate(rangeKm, sweep.elevationDegrees);
      if (groundKm > radiusKm * Math.SQRT2) break;
      for (let row = 0; row < sweep.rowCount; row++) {
        const angle = ((row + 0.5) / sweep.rowCount) * 2 * Math.PI;
        const column = Math.floor(
          (Math.sin(angle) * groundKm + radiusKm) / cellKm,
        );
        const line = Math.floor(
          (radiusKm - Math.cos(angle) * groundKm) / cellKm,
        );
        if (column < 0 || column >= gridSize) continue;
        if (line < 0 || line >= gridSize) continue;

        const cell = line * gridSize + column;
        counts[cell]++;
        const value = toValue(reflectivity, codes[row * gateCount + gate]);
        const alike =
          correlation && gate < correlation.gateCount
            ? toValue(
                correlation,
                correlation.codes[row * correlation.gateCount + gate],
              )
            : null;
        const isWeather = value !== null && (alike === null || alike > 0.8);
        sums[cell] += isWeather ? Math.max(floorDbz, value) : floorDbz;
      }
    }
  }

  const values = Float32Array.from(sums, (sum, cell) =>
    counts[cell] ? sum / counts[cell] : floorDbz,
  );
  blur2({ data: values, height: gridSize, width: gridSize }, 1);
  return { cellKm, timestamp, values };
}
export type toWeatherGrid = typeof toWeatherGrid;

/** Finds the shift that best lines up echoes a few scans apart. */
export function estimateMotion(grids: WeatherGrid[]): Motion | null {
  const step = Math.min(3, grids.length - 1);
  if (step < 1) return null;
  const { cellKm } = grids[0];
  const reduced = grids.map(({ values }) => reduceGrid(values));
  const motions: Motion[] = [];
  for (let index = 0; index + step < grids.length; index++) {
    const hours =
      (grids[index + step].timestamp - grids[index].timestamp) / 3_600_000;
    if (hours <= 0 || hours > 1) continue;
    const shift = matchShift(
      reduced[index],
      reduced[index + step],
      hours,
      cellKm,
    );
    if (!shift) continue;
    motions.push({
      east: (shift.column * cellKm * 2) / hours,
      north: (-shift.line * cellKm * 2) / hours,
    });
  }
  if (motions.length === 0) return null;
  const middle = (values: number[]) =>
    values.toSorted((left, right) => left - right)[values.length >> 1];
  return {
    east: middle(motions.map(({ east }) => east)),
    north: middle(motions.map(({ north }) => north)),
  };
}
export type estimateMotion = typeof estimateMotion;

const reducedSize = gridSize / 2;
const fastestKmh = 130;

function reduceGrid(values: Float32Array) {
  const reduced = new Float32Array(reducedSize * reducedSize);
  for (let line = 0; line < gridSize; line++) {
    for (let column = 0; column < gridSize; column++) {
      const cell = (line >> 1) * reducedSize + (column >> 1);
      const value = values[line * gridSize + column];
      reduced[cell] += Math.max(0, value - 10) / 4;
    }
  }
  return reduced;
}

function matchShift(
  before: Float32Array,
  after: Float32Array,
  hours: number,
  cellKm: number,
) {
  const reach = Math.ceil((fastestKmh * hours) / (cellKm * 2));
  const side = 2 * reach + 1;
  const scores = new Float64Array(side * side);

  for (let down = -reach; down <= reach; down++) {
    for (let across = -reach; across <= reach; across++) {
      let product = 0;
      let beforeEnergy = 0;
      let afterEnergy = 0;
      const firstLine = Math.max(0, -down);
      const lastLine = Math.min(reducedSize, reducedSize - down);
      const firstColumn = Math.max(0, -across);
      const lastColumn = Math.min(reducedSize, reducedSize - across);
      for (let line = firstLine; line < lastLine; line++) {
        const from = line * reducedSize;
        const to = (line + down) * reducedSize + across;
        for (let column = firstColumn; column < lastColumn; column++) {
          const a = before[from + column];
          const b = after[to + column];
          product += a * b;
          beforeEnergy += a * a;
          afterEnergy += b * b;
        }
      }
      const energy = Math.sqrt(beforeEnergy * afterEnergy);
      // Too little echo to follow.
      scores[(down + reach) * side + across + reach] =
        energy > 500 ? product / energy : 0;
    }
  }

  let best = 0;
  for (let index = 1; index < scores.length; index++) {
    if (scores[index] > scores[best]) best = index;
  }
  if (scores[best] < 0.4) return null;
  const line = Math.floor(best / side);
  const column = best % side;
  // A match on the rim means the true shift is probably out of reach.
  if (line === 0 || column === 0 || line === side - 1 || column === side - 1) {
    return null;
  }
  const refine = (low: number, middle: number, high: number) => {
    const curve = low - 2 * middle + high;
    return curve < 0 ? (low - high) / (2 * curve) : 0;
  };
  return {
    column:
      column - reach + refine(scores[best - 1], scores[best], scores[best + 1]),
    line:
      line -
      reach +
      refine(scores[best - side], scores[best], scores[best + side]),
  };
}

/** Moves both neighbours along the storm's path and blends them. */
export function blendGrids(
  before: WeatherGrid,
  after: WeatherGrid,
  share: number,
  motion: Motion | null,
  output: Float32Array,
) {
  const hours = (after.timestamp - before.timestamp) / 3_600_000;
  const across = ((motion?.east ?? 0) * hours) / before.cellKm;
  const down = (-(motion?.north ?? 0) * hours) / before.cellKm;
  for (let line = 0; line < gridSize; line++) {
    for (let column = 0; column < gridSize; column++) {
      const early = sample(
        before.values,
        column - across * share,
        line - down * share,
      );
      const late = sample(
        after.values,
        column + across * (1 - share),
        line + down * (1 - share),
      );
      output[line * gridSize + column] = early * (1 - share) + late * share;
    }
  }
}
export type blendGrids = typeof blendGrids;

function sample(values: Float32Array, column: number, line: number) {
  const x = Math.min(gridSize - 1.001, Math.max(0, column));
  const y = Math.min(gridSize - 1.001, Math.max(0, line));
  const left = Math.floor(x);
  const top = Math.floor(y);
  const right = x - left;
  const bottom = y - top;
  const cell = top * gridSize + left;
  return (
    (values[cell] * (1 - right) + values[cell + 1] * right) * (1 - bottom) +
    (values[cell + gridSize] * (1 - right) +
      values[cell + gridSize + 1] * right) *
      bottom
  );
}
