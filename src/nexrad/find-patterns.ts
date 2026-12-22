import type { SweepMoment, Volume } from "./volume.ts";
import { locateGate } from "./geometry.ts";
import { toValue } from "./volume.ts";
import { gridSize, toWeatherGrid } from "./weather-grid.ts";

const gridRadiusKm = 200;
const gridCellKm = (2 * gridRadiusKm) / gridSize;

export const patternKinds = [
  "debris",
  "rotation",
  "hail",
  "line",
  "downpour",
  "wildlife",
  "widespread",
] as const;
export type PatternKind = (typeof patternKinds)[number];

export type Pattern = {
  azimuth: number;
  detail: string;
  groundKm: number;
  kind: PatternKind;
  /** From 0 to 100, comparable between kinds. */
  score: number;
};

/** True once a volume holds the two low sweeps that findPatterns reads. */
export function hasLowSweeps(volume: Volume) {
  return Boolean(
    volume.tilts("REF")[0]?.complete && volume.tilts("VEL")[0]?.complete,
  );
}
export type hasLowSweeps = typeof hasLowSweeps;

/**
 * Looks for the shapes a forecaster would stop at. These are simple rules on
 * the lowest tilt of one scan, so treat each hit as a reason to look, not as
 * a warning.
 */
export function findPatterns(volume: Volume, timestamp: number): Pattern[] {
  return [
    ...findRotation(volume),
    ...findHail(volume),
    ...findAreas(volume, timestamp),
    ...findWildlife(volume),
  ].toSorted((left, right) => right.score - left.score);
}
export type findPatterns = typeof findPatterns;

type Cell = { gate: number; row: number; strength: number };

const clampScore = (score: number) =>
  Math.round(Math.min(100, Math.max(0, score)));

function toGate(moment: SweepMoment, rangeKm: number) {
  return Math.round((rangeKm - moment.firstGateKm) / moment.gateSizeKm);
}

function readGate(moment: SweepMoment, row: number, gate: number) {
  if (gate < 0 || gate >= moment.gateCount) return null;
  return toValue(moment, moment.codes[row * moment.gateCount + gate]);
}

/** Joins neighbouring cells, wrapping around north. */
function toClusters(cells: Cell[], rowCount: number, gateReach: number) {
  const byPosition = new Map(
    cells.map((cell) => [cell.row * 4096 + cell.gate, cell]),
  );
  const clusters: Cell[][] = [];
  for (const start of cells) {
    if (!byPosition.delete(start.row * 4096 + start.gate)) continue;
    const cluster = [start];
    for (const cell of cluster) {
      for (let across = -1; across <= 1; across++) {
        for (let along = -gateReach; along <= gateReach; along++) {
          const row = (cell.row + across + rowCount) % rowCount;
          const position = row * 4096 + cell.gate + along;
          const neighbour = byPosition.get(position);
          if (!neighbour) continue;
          byPosition.delete(position);
          cluster.push(neighbour);
        }
      }
    }
    clusters.push(cluster);
  }
  return clusters;
}

function toPlace(
  cell: Cell,
  moment: SweepMoment,
  sweep: { elevationDegrees: number; rowCount: number },
) {
  const rangeKm = moment.firstGateKm + cell.gate * moment.gateSizeKm;
  return {
    azimuth: ((cell.row + 0.5) / sweep.rowCount) * 360,
    groundKm: locateGate(rangeKm, sweep.elevationDegrees).groundKm,
  };
}

/** Wind toward the radar right beside wind away from it, inside a storm. */
function findRotation(volume: Volume): Pattern[] {
  const doppler = volume.tilts("VEL")[0];
  const velocity = doppler?.moments.VEL;
  const survey = volume.tilts("REF")[0];
  const reflectivity = survey?.moments.REF;
  if (!doppler || !velocity || !survey || !reflectivity) return [];
  const correlation = survey.moments.RHO;
  const { nyquist, rowCount } = doppler;
  if (nyquist < 20) return [];

  const first = toGate(velocity, 15);
  const last = Math.min(velocity.gateCount - 2, toGate(velocity, 150));
  const smooth = new Float32Array(rowCount * velocity.gateCount).fill(NaN);
  for (let row = 0; row < rowCount; row++) {
    for (let gate = first; gate < last; gate++) {
      const near = [-1, 0, 1]
        .map((step) => readGate(velocity, row, gate + step))
        .filter((value) => value !== null)
        .toSorted((left, right) => left - right);
      if (near.length === 3) smooth[row * velocity.gateCount + gate] = near[1];
    }
  }

  const surveyRow = (row: number) =>
    Math.floor((row / rowCount) * survey.rowCount);
  const cells: Cell[] = [];
  const reach = Math.max(1, Math.round(rowCount / 360));
  for (let row = 0; row < rowCount; row++) {
    const next = (row + reach) % rowCount;
    for (let gate = first; gate < last; gate++) {
      const left = smooth[row * velocity.gateCount + gate];
      const right = smooth[next * velocity.gateCount + gate];
      const difference = right - left;
      // A jump of about twice the limit is velocity wrapping, not wind.
      if (!(difference >= 28 && difference <= nyquist * 1.5)) continue;
      if (left > -8 || right < 8) continue;
      const echo = readGate(reflectivity, surveyRow(row), gate);
      if (echo === null || echo < 25) continue;
      cells.push({ gate, row, strength: difference });
    }
  }

  const patterns = toClusters(cells, rowCount, 2).flatMap(
    (cluster): Pattern[] => {
      const rows = new Set(cluster.map(({ row }) => row)).size;
      const gates = new Set(cluster.map(({ gate }) => gate)).size;
      if (cluster.length < 8 || rows < 2 || gates < 4) return [];
      const strongest = cluster.reduce((best, cell) =>
        cell.strength > best.strength ? cell : best,
      );
      const place = toPlace(strongest, velocity, doppler);
      const change = Math.round(strongest.strength);

      let debris = 0;
      if (correlation) {
        for (let across = -6; across <= 6; across++) {
          const row =
            (surveyRow(strongest.row) + across + survey.rowCount) %
            survey.rowCount;
          for (let along = -10; along <= 10; along++) {
            const gate = strongest.gate + along;
            const alike = readGate(correlation, row, gate);
            const echo = readGate(reflectivity, row, gate);
            if (alike !== null && alike < 0.8 && echo !== null && echo >= 35) {
              debris++;
            }
          }
        }
      }
      if (debris >= 10) {
        return [
          {
            ...place,
            detail: `Wind shifts ${change} m/s across a tight couplet, with jumbled echoes that could be lofted debris`,
            kind: "debris",
            score: clampScore(70 + change / 2),
          },
        ];
      }
      return [
        {
          ...place,
          detail: `Wind shifts ${change} m/s between neighbouring beams`,
          kind: "rotation",
          score: clampScore(35 + change),
        },
      ];
    },
  );
  // One storm often shows up as several clusters. Keep the clearest.
  return patterns
    .toSorted((left, right) => right.score - left.score)
    .slice(0, 1);
}

/** Very strong echoes that aren't flat like big raindrops are. */
function findHail(volume: Volume): Pattern[] {
  const sweep = volume.tilts("REF")[0];
  const reflectivity = sweep?.moments.REF;
  const shape = sweep?.moments.ZDR;
  const correlation = sweep?.moments.RHO;
  if (!sweep || !reflectivity || !shape || !correlation) return [];

  const cells: Cell[] = [];
  const last = Math.min(shape.gateCount, toGate(reflectivity, 200));
  for (let row = 0; row < sweep.rowCount; row++) {
    for (let gate = toGate(reflectivity, 15); gate < last; gate++) {
      const echo = readGate(reflectivity, row, gate);
      if (echo === null || echo < 58) continue;
      const flatness = readGate(shape, row, gate);
      const alike = readGate(correlation, row, gate);
      if (flatness === null || flatness < -1 || flatness > 1.2) continue;
      // Below this it is more likely a hillside or a wind farm.
      if (alike === null || alike < 0.85) continue;
      cells.push({ gate, row, strength: echo });
    }
  }

  const best = toClusters(cells, sweep.rowCount, 2)
    .filter((cluster) => cluster.length >= 15)
    .toSorted((left, right) => right.length - left.length)[0];
  if (!best) return [];
  const strongest = best.reduce((top, cell) =>
    cell.strength > top.strength ? cell : top,
  );
  return [
    {
      ...toPlace(strongest, reflectivity, sweep),
      detail: `A ${Math.round(strongest.strength)} dBZ core whose echoes tumble like hail`,
      kind: "hail",
      score: clampScore(strongest.strength + Math.log2(best.length) * 3 - 10),
    },
  ];
}

/** Long lines of storms, intense cores and broad rain or snow. */
function findAreas(volume: Volume, timestamp: number): Pattern[] {
  const { values } = toWeatherGrid(volume, {
    radiusKm: gridRadiusKm,
    timestamp,
  });
  const patterns: Pattern[] = [];
  const cellArea = gridCellKm ** 2;

  const toKm = (cell: number) => ({
    east: ((cell % gridSize) + 0.5) * gridCellKm - gridRadiusKm,
    north: gridRadiusKm - (Math.floor(cell / gridSize) + 0.5) * gridCellKm,
  });
  const toPolar = ({ east, north }: { east: number; north: number }) => ({
    azimuth: ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360,
    groundKm: Math.hypot(east, north),
  });

  for (const area of toAreas(values, 40)) {
    const points = area.map(toKm);
    const east = points.reduce((sum, point) => sum + point.east, 0);
    const north = points.reduce((sum, point) => sum + point.north, 0);
    const middle = { east: east / points.length, north: north / points.length };
    let xx = 0;
    let xy = 0;
    let yy = 0;
    for (const point of points) {
      const x = point.east - middle.east;
      const y = point.north - middle.north;
      xx += x * x;
      xy += x * y;
      yy += y * y;
    }
    const spread = Math.hypot((xx - yy) / 2, xy);
    const average = (xx + yy) / 2;
    // Four standard deviations spans an evenly filled bar.
    const long = Math.sqrt(((average + spread) / points.length) * 12);
    const wide = Math.sqrt(
      (Math.max(0, average - spread) / points.length) * 12,
    );
    if (long < 90 || long / Math.max(wide, gridCellKm) < 3.5) continue;
    patterns.push({
      ...toPolar(middle),
      detail: `An unbroken line of storms about ${Math.round(long / 10) * 10} km long`,
      kind: "line",
      score: clampScore(40 + long / 6),
    });
  }

  const intense = toAreas(values, 50).toSorted(
    (left, right) => right.length - left.length,
  )[0];
  if (intense && intense.length >= 8) {
    const strongest = intense.reduce((best, cell) =>
      values[cell] > values[best] ? cell : best,
    );
    const area = intense.length * cellArea;
    patterns.push({
      ...toPolar(toKm(strongest)),
      detail: `${area} km² of echoes above 50 dBZ`,
      kind: "downpour",
      score: clampScore(35 + Math.log2(intense.length) * 6),
    });
  }

  let covered = 0;
  let total = 0;
  let strongest = -1;
  for (let cell = 0; cell < values.length; cell++) {
    const { groundKm } = toPolar(toKm(cell));
    if (groundKm > 150 || groundKm < 10) continue;
    total++;
    if (values[cell] >= 20) covered++;
    if (strongest === -1 || values[cell] > values[strongest]) strongest = cell;
  }
  const share = covered / total;
  if (share >= 0.4) {
    patterns.push({
      ...toPolar(toKm(strongest)),
      detail: `Rain or snow over ${Math.round(share * 100)}% of the sky within 150 km`,
      kind: "widespread",
      score: clampScore(share * 60),
    });
  }
  return patterns;
}

/** Groups of touching grid cells at or above a strength. */
function toAreas(values: Float32Array, minimum: number) {
  const seen = new Uint8Array(values.length);
  const areas: number[][] = [];
  for (let start = 0; start < values.length; start++) {
    if (seen[start] || values[start] < minimum) continue;
    seen[start] = 1;
    const area = [start];
    for (const cell of area) {
      const column = cell % gridSize;
      const neighbours = [cell - gridSize, cell + gridSize];
      if (column > 0) neighbours.push(cell - 1);
      if (column < gridSize - 1) neighbours.push(cell + 1);
      for (const neighbour of neighbours) {
        if (neighbour < 0 || neighbour >= values.length) continue;
        if (seen[neighbour] || values[neighbour] < minimum) continue;
        seen[neighbour] = 1;
        area.push(neighbour);
      }
    }
    areas.push(area);
  }
  return areas;
}

/** A broad, faint bloom of mismatched echoes: usually birds, bats or bugs. */
function findWildlife(volume: Volume): Pattern[] {
  const sweep = volume.tilts("REF")[0];
  const reflectivity = sweep?.moments.REF;
  const correlation = sweep?.moments.RHO;
  if (!sweep || !reflectivity || !correlation) return [];

  const first = toGate(reflectivity, 20);
  const last = Math.min(correlation.gateCount, toGate(reflectivity, 80));
  const sectors = 16;
  const wild = new Float64Array(sectors);
  let weather = 0;
  for (let row = 0; row < sweep.rowCount; row++) {
    const sector = Math.floor((row / sweep.rowCount) * sectors);
    for (let gate = first; gate < last; gate++) {
      const echo = readGate(reflectivity, row, gate);
      const alike = readGate(correlation, row, gate);
      if (echo === null || alike === null || echo < 5) continue;
      if (alike > 0.95) weather++;
      else if (alike < 0.85 && echo < 35) wild[sector]++;
    }
  }

  const total = sweep.rowCount * (last - first);
  const share = wild.reduce((sum, count) => sum + count, 0) / total;
  // Hills fill a few directions; animals on the wing fill most of them.
  const filled = wild.filter((count) => count / (total / sectors) > 0.1).length;
  if (share < 0.25 || filled < 10 || weather / total > 0.1) return [];
  const densest = wild.indexOf(Math.max(...wild));
  return [
    {
      azimuth: ((densest + 0.5) / sectors) * 360,
      detail: `Faint, mismatched echoes over ${Math.round(share * 100)}% of the sky nearby, like birds, bats or insects`,
      groundKm: 50,
      kind: "wildlife",
      score: clampScore(30 + share * 50),
    },
  ];
}
