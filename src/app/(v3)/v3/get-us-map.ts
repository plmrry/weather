import type { Position } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import { geoAlbersUsa } from "d3";
import { cacheLife, cacheTag } from "next/cache";
import * as topojsonClient from "topojson-client";

type AtlasTopology = Topology<{
  nation: GeometryCollection;
  states: GeometryCollection<{ name: string }>;
}>;

/** The size us-atlas draws its projected maps at. */
export const usMapSize = { height: 610, width: 975 };

const smallestStep = 1.5;

/** State borders and coastlines as SVG paths, with Alaska and Hawaii inset. */
export async function getUsMap() {
  "use cache: remote";
  cacheLife("max");
  cacheTag("us-map");

  const { default: map } = await import("us-atlas/states-albers-10m.json");
  const atlas = map as unknown as AtlasTopology;
  const { nation, states } = atlas.objects;
  return {
    borders: toPath(
      topojsonClient.mesh(atlas, states, (left, right) => left !== right)
        .coordinates,
    ),
    coast: toPath(topojsonClient.mesh(atlas, nation).coordinates),
  };
}
export type getUsMap = typeof getUsMap;

/** Places a station on the map, or returns null when it is off the map. */
export function projectToUsMap(coordinates: [number, number]) {
  // The scale and center that us-atlas projects with.
  const projection = geoAlbersUsa()
    .scale(1300)
    .translate([usMapSize.width / 2, usMapSize.height / 2]);
  return projection(coordinates);
}
export type projectToUsMap = typeof projectToUsMap;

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
