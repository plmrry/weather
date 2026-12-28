import type { Position } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import * as d3 from "d3";
import { cacheLife, cacheTag } from "next/cache";
import * as topojsonClient from "topojson-client";
/** The size us-atlas draws its projected maps at. */
export const usMapSize = { height: 610, width: 975 };

const smallestStep = 1.5;

export async function getUsMapTopology() {
  "use cache: remote";
  cacheLife("max");
  cacheTag("us-map-topology");

  const topology = (await import("us-atlas/states-10m.json").then(
    (mod) => mod.default,
  )) as Topology<{
    nation: GeometryCollection;
    states: GeometryCollection<{ name: string }>;
  }>;

  return topology;
}
export type getUsMapTopology = typeof getUsMapTopology;

export async function getUsMap() {
  "use cache: remote";
  cacheLife("max");
  cacheTag("us-map");

  const map = (await import("us-atlas/states-albers-10m.json").then(
    (mod) => mod.default,
  )) as Topology<{
    nation: GeometryCollection;
    states: GeometryCollection<{ name: string }>;
  }>;

  const { nation, states } = map.objects;

  const nationFeature = topojsonClient.feature(map, nation);

  const stateBordersMesh = topojsonClient.mesh(
    map,
    states,
    (left, right) => left !== right,
  );

  const coastMesh = topojsonClient.mesh(map, nation);

  const bordersPath = toPath(stateBordersMesh.coordinates);

  const coastPath = toPath(coastMesh.coordinates);

  return {
    borders: bordersPath,
    coast: coastPath,
    coastMesh,
    nationFeature,
    stateBordersMesh,
  };
}
export type getUsMap = typeof getUsMap;

/** Leaves out detail too small to see, which makes the path much shorter. */
function toPath(lines: Position[][]) {
  return lines
    .flatMap((line) => {
      const kept: Position[] = [];
      for (const [index, point] of line.entries()) {
        const previous = kept.at(-1);
        const step = previous
          ? Math.hypot(point[0] - previous[0], point[1] - previous[1])
          : Infinity;
        if (step >= smallestStep || index === line.length - 1) kept.push(point);
      }
      if (kept.length < 3 && line.length > 2) return [];
      return `M${kept.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}`;
    })
    .join("");
}

/**
 *
 * @deprecated
 */
export function projectToUsMap(coordinates: [number, number]) {
  // The scale and center that us-atlas projects with.
  const projection = d3
    .geoAlbersUsa()
    .scale(1300)
    .translate([usMapSize.width / 2, usMapSize.height / 2]);
  return projection(coordinates);
}
export type projectToUsMap = typeof projectToUsMap;
