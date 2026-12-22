import type { MultiLineString } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import { geoAzimuthalEquidistant, geoStream } from "d3";
import { cacheLife, cacheTag } from "next/cache";
import * as topojsonClient from "topojson-client";

/** Polylines in kilometres from the radar: x east, y north, flattened. */
export type SiteLines = { counties: number[][]; states: number[][] };

const stateRadiusKm = 470;
const countyRadiusKm = 260;

type AtlasTopology = Topology<{
  counties: GeometryCollection<{ name: string }>;
  nation: GeometryCollection;
  states: GeometryCollection<{ name: string }>;
}>;

/**
 * State and county lines around a radar, flattened with the same distances
 * and bearings the radar measures so that they line up with the raw gates.
 */
export async function getSiteLines(
  longitude: number,
  latitude: number,
): Promise<SiteLines> {
  "use cache: remote";
  cacheLife("max");
  cacheTag("site-lines");

  // Loaded on demand: the map is large and only a cache miss needs it.
  const { default: map } = await import("us-atlas/counties-10m.json");
  const atlas = map as unknown as AtlasTopology;
  const { counties, nation, states } = atlas.objects;

  const project = (lines: MultiLineString, radiusKm: number) =>
    projectLines(lines, [longitude, latitude], radiusKm);

  return {
    counties: project(
      topojsonClient.mesh(
        atlas,
        counties,
        // The first two digits of a county code are its state.
        (left, right) =>
          left !== right &&
          String(left.id).slice(0, 2) === String(right.id).slice(0, 2),
      ),
      countyRadiusKm,
    ),
    states: [
      ...project(
        topojsonClient.mesh(atlas, states, (left, right) => left !== right),
        stateRadiusKm,
      ),
      ...project(topojsonClient.mesh(atlas, nation), stateRadiusKm),
    ],
  };
}
export type getSiteLines = typeof getSiteLines;

function projectLines(
  lines: MultiLineString,
  center: [number, number],
  radiusKm: number,
) {
  const earthRadiusKm = 6371;
  const projection = geoAzimuthalEquidistant()
    .rotate([-center[0], -center[1]])
    .translate([0, 0])
    .scale(earthRadiusKm)
    .clipAngle((radiusKm / earthRadiusKm) * (180 / Math.PI))
    .precision(0);

  const output: number[][] = [];
  let line: number[] = [];
  const round = (value: number) => Math.round(value * 10) / 10;
  geoStream(
    lines,
    projection.stream({
      lineEnd() {
        if (line.length >= 4) output.push(line);
      },
      lineStart() {
        line = [];
      },
      point(x, y) {
        const east = round(x);
        const north = round(-y);
        if (line.at(-2) === east && line.at(-1) === north) return;
        line.push(east, north);
      },
      polygonEnd() {},
      polygonStart() {},
    }),
  );
  return output;
}
