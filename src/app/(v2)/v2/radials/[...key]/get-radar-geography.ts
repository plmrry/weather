import "server-only";
import type { FeatureCollection } from "geojson";
import * as d3 from "d3";
import { cacheLife } from "next/cache";
import { mesh } from "topojson-client";
import { gateDistanceLimitKm } from "#/app/(v2)/v2/gate-distance-limit";

const earthRadiusKm = 6371.0088;
const degreesPerRadian = 180 / Math.PI;
const clipRadiusDegrees =
  (gateDistanceLimitKm / earthRadiusKm) * degreesPerRadian;
const stateBoundariesUrl =
  "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";
const primaryRoadsUrl =
  "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/1/query";
const roadPageSize = 2000;
const geographyTimeoutMs = 15000;

type RoadBounds = [west: number, south: number, east: number, north: number];

export async function getRadarGeography(props: {
  latitude: number;
  longitude: number;
}) {
  "use cache";

  const { latitude, longitude } = props;
  if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) {
    cacheLife("minutes");
    return { roadsPath: null, statesPath: null };
  }

  const projection = d3
    .geoAzimuthalEquidistant()
    .rotate([-longitude, -latitude])
    .translate([0, 0])
    .scale(earthRadiusKm)
    .clipAngle(clipRadiusDegrees);
  const path = d3.geoPath(projection).digits(2);
  const [roads, states] = await Promise.allSettled([
    getRoadsPath(path, getRoadBounds(props)),
    getStatesPath(path),
  ]);

  if (roads.status === "fulfilled" && states.status === "fulfilled") {
    cacheLife("weeks");
  } else {
    cacheLife("minutes");
  }
  return {
    roadsPath: roads.status === "fulfilled" ? roads.value : null,
    statesPath: states.status === "fulfilled" ? states.value : null,
  };
}
export type getRadarGeography = typeof getRadarGeography;

function getRoadBounds(props: {
  latitude: number;
  longitude: number;
}): RoadBounds[] {
  const south = Math.max(-90, props.latitude - clipRadiusDegrees);
  const north = Math.min(90, props.latitude + clipRadiusDegrees);
  if (south === -90 || north === 90) return [[-180, south, 180, north]];

  const longitudeOffset =
    Math.asin(
      Math.min(
        1,
        Math.sin(gateDistanceLimitKm / earthRadiusKm) /
          Math.cos(props.latitude / degreesPerRadian),
      ),
    ) * degreesPerRadian;
  const west = props.longitude - longitudeOffset;
  const east = props.longitude + longitudeOffset;

  if (west < -180) {
    return [
      [west + 360, south, 180, north],
      [-180, south, east, north],
    ];
  }
  if (east > 180) {
    return [
      [west, south, 180, north],
      [-180, south, east - 360, north],
    ];
  }
  return [[west, south, east, north]];
}

async function* getRoadPages(bounds: RoadBounds, signal: AbortSignal) {
  const url = new URL(primaryRoadsUrl);
  url.search = new URLSearchParams({
    f: "geojson",
    geometry: bounds.join(","),
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    maxAllowableOffset: "0.01",
    orderByFields: "OBJECTID ASC",
    outFields: "OBJECTID",
    outSR: "4326",
    resultRecordCount: String(roadPageSize),
    returnGeometry: "true",
    spatialRel: "esriSpatialRelIntersects",
    where: "1=1",
  }).toString();

  let offset = 0;
  let moreResults = true;
  while (moreResults) {
    url.searchParams.set("resultOffset", String(offset));
    const response = await fetch(url, { cache: "no-store", signal });
    if (!response.ok) throw new Error(`Road query failed: ${response.status}`);

    const page = (await response.json()) as {
      exceededTransferLimit?: boolean;
      properties?: { exceededTransferLimit?: boolean };
    } & FeatureCollection;
    if (page.type !== "FeatureCollection" || !Array.isArray(page.features)) {
      throw new Error("Unexpected road query response.");
    }

    yield page.features;
    moreResults =
      (page.exceededTransferLimit ?? page.properties?.exceededTransferLimit) ===
      true;
    offset += roadPageSize;
  }
}

async function getRoadsPath(path: d3.GeoPath, bounds: RoadBounds[]) {
  const signal = AbortSignal.timeout(geographyTimeoutMs);
  const seenIds = new Set<number | string>();
  const paths = await Promise.all(
    bounds.map(async (envelope) => {
      const parts: string[] = [];
      for await (const page of getRoadPages(envelope, signal)) {
        const features = page.filter(({ id }) => {
          if (id === undefined) return true;
          if (seenIds.has(id)) return false;
          seenIds.add(id);
          return true;
        });
        const part = path({ features, type: "FeatureCollection" });
        if (part) parts.push(part);
      }
      return parts.join("");
    }),
  );
  return paths.join("") || null;
}

async function getStatesPath(path: d3.GeoPath) {
  const response = await fetch(stateBoundariesUrl, {
    cache: "no-store",
    signal: AbortSignal.timeout(geographyTimeoutMs),
  });
  if (!response.ok) {
    throw new Error(`State boundary request failed: ${response.status}`);
  }

  const topology = (await response.json()) as Parameters<typeof mesh>[0];
  const states = topology.objects.states as Parameters<typeof mesh>[1];
  if (states?.type !== "GeometryCollection") {
    throw new Error("Unexpected state boundary response.");
  }
  return path(mesh(topology, states));
}
