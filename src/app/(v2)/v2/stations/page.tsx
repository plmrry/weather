import React from "react";
import type { FeatureCollection, Point } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import * as d3 from "d3";
import { cacheLife, cacheTag, io } from "next/cache";
import Link from "next/link";
import * as topojsonClient from "topojson-client";

const mapWidth = 1000;
const mapHeight = mapWidth;

const excludeStates = new Set([
  "Alaska",
  "American Samoa",
  "Commonwealth of the Northern Mariana Islands",
  "Guam",
  "Hawaii",
  "Puerto Rico",
  "United States Virgin Islands",
]);

export default function RadarListPage() {
  return (
    <section
      aria-labelledby="radar-list-title"
      className="mbe-6 w-full max-w-5xl"
    >
      <h2 className="mbe-2 text-lg font-semibold" id="radar-list-title">
        U.S. NEXRAD stations
      </h2>
      <figure className="grid aspect-square w-full max-sm:my-[-12%] sm:p-10">
        <svg
          className="overflow-visible grid-area-main"
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
        >
          <React.Suspense name="StateBorders">
            <StateBorders />
          </React.Suspense>
        </svg>
        <React.Suspense name="RadarStations">
          {/* <RadarStations /> */}
          <Stations />
        </React.Suspense>
      </figure>
      <React.Suspense name="StationList">
        <StationList />
      </React.Suspense>
    </section>
  );
}
export type RadarListPage = typeof RadarListPage;

/** Names for touch screens, where the map can't show them by hovering. */
async function StationList() {
  const { features } = await loadUsRadarStations();
  const stations = features.toSorted((left, right) =>
    left.properties.name.localeCompare(right.properties.name),
  );
  return (
    <ul
      className="relative hidden columns-2 gap-4 text-sm pointer-coarse:block"
      role="list"
    >
      {stations.map(({ properties: { id, name } }) => (
        <li className="break-inside-avoid" key={id}>
          <Link
            className="block py-3"
            href={`/v2/stations/${id}`}
            prefetch={false}
          >
            {name} <span className="font-mono text-xs opacity-50">{id}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
type StationList = typeof StationList;

async function StateBorders() {
  const mapData = await getMapData();

  const projection = mapData.projection;

  const geoPath = d3.geoPath(projection).digits(1);

  const stateBordersPath = geoPath(mapData.stateBordersMesh) ?? undefined;
  const statesOutlinePath = geoPath(mapData.statesOutline) ?? undefined;

  return (
    <>
      <path
        className="pointer-events-none fill-none stroke-current/20"
        d={stateBordersPath}
        vectorEffect="non-scaling-stroke"
      />
      <path
        className="pointer-events-none fill-none stroke-current/50"
        d={statesOutlinePath}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}
type StateBorders = typeof StateBorders;

function isNumber(d: unknown): d is number {
  return Number.isFinite(d);
}

async function Stations() {
  const mapData = await getMapData();

  const projection = mapData.projection;

  const clipExtent = projection.clipExtent();

  const xMax = clipExtent?.at(1)?.at(0);
  const yMax = clipExtent?.at(1)?.at(1);

  if (!isNumber(xMax) || !isNumber(yMax)) {
    throw new Error("Invalid map dimensions");
  }

  const contains = (x: number, y: number) =>
    d3.polygonContains(
      [
        [0, 0],
        [xMax, 0],
        [xMax, yMax],
        [0, yMax],
      ],
      [x, y],
    );

  const stations = await loadUsRadarStations();

  const mappedStations: {
    latitude: number;
    longitude: number;
    stationFeature: (typeof stations.features)[number];
    x: number;
    xPercent: number;
    y: number;
    yPercent: number;
  }[] = [];

  for (const stationFeature of stations.features) {
    const geometry = stationFeature.geometry;
    const [longitude, latitude] = geometry.coordinates;
    const projected = projection([longitude, latitude]);

    const [x, y] = projected ?? [NaN, NaN];

    if (!isNumber(x) || !isNumber(y)) {
      console.warn(
        `Invalid projected coordinates: [${x}, ${y}] for original coordinates: [${longitude}, ${latitude}]`,
      );
      continue;
    }

    const inInBounds = contains(x, y);

    if (!inInBounds) {
      continue;
    }

    const xPercent = (x / xMax) * 100;
    const yPercent = (y / yMax) * 100;

    const output = {
      latitude,
      longitude,
      stationFeature,
      x,
      xPercent,
      y,
      yPercent,
    };

    mappedStations.push(output);
  }

  const flatPoints = mappedStations.flatMap((d) => [d.xPercent, d.yPercent]);

  const typedArray = new Float64Array(flatPoints);

  const delaunay = new d3.Delaunay(typedArray);

  const voronoi = delaunay.voronoi([0, 0, 100, 100]);

  return (
    <div className="relative size-full grid-area-main">
      {mappedStations.map(
        ({ stationFeature, x, xPercent, y, yPercent }, index) => {
          if (
            x === null ||
            y === null ||
            xPercent === null ||
            yPercent === null
          )
            return null;

          const stationId = stationFeature.properties.id;
          const stationName = stationFeature.properties.name;

          const voronoiCellPoints = voronoi.cellPolygon(index) ?? [];

          const polygonString = voronoiCellPoints
            .map(([x, y]) => `${x}% ${y}%`)
            .join(", ");

          return (
            <Link
              className="group absolute inset-0 cursor-pointer opacity-10 transition-opacity duration-200 [border-shape:polygon(var(--points))] not-supports-[border-shape:circle()]:pointer-events-none hover:isolate hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-70"
              data-station-voronoi
              href={`/v2/stations/${stationId}`}
              key={stationId}
              prefetch
              style={{
                ["--points" as keyof React.CSSProperties]: `${polygonString}`,
              }}
            >
              {/* Without border-shape, this is the part that can be pressed.
                  Clipping the link itself would cut off the name. */}
              <span className="pointer-events-auto absolute inset-0 hidden [clip-path:polygon(var(--points))] not-supports-[border-shape:circle()]:block" />
              <div
                className="pointer-events-none absolute inset-s-(--x) inset-bs-(--y) size-2 rounded-full bg-white pointer-coarse:size-1.5"
                data-station-dot
                style={{
                  ["--x" as keyof React.CSSProperties]: `${xPercent}%`,
                  ["--y" as keyof React.CSSProperties]: `${yPercent}%`,
                }}
              >
                <div
                  className="pointer-events-none absolute inset-1/2 w-fit -translate-x-1/2 translate-y-[calc(-50%-1rem)] align-middle text-xs leading-0 text-nowrap whitespace-nowrap pointer-coarse:hidden"
                  data-station-label
                >
                  {stationName}
                </div>
              </div>
            </Link>
          );
        },
      )}
    </div>
  );
}

const getUsRadarStations = React.cache(async function getUsRadarStations() {
  "use cache: remote";
  cacheLife("weeks");
  cacheTag("us-radar-stations");
  const response = await fetch(
    "https://api.weather.gov/radar/stations?stationType=WSR-88D",
    {
      headers: {
        "User-Agent": "(https://weather.cafe, support@paulmurray.lol)",
      },
      signal: AbortSignal.timeout(8000),
    },
  );
  const catalog = (await response.json()) as FeatureCollection<
    Point,
    { id: string; name: string; stationType: string }
  >;
  return catalog;
});
type getUsRadarStations = typeof getUsRadarStations;

async function loadUsRadarStations() {
  return getUsRadarStations().catch(async (error: unknown) => {
    // The weather service is sometimes slow. Don't fail the build over it:
    // leave this part to be rendered when somebody visits.
    console.error("Radar station catalog failed:", error);
    await io();
    return getUsRadarStations();
  });
}
type loadUsRadarStations = typeof loadUsRadarStations;

async function getMapData() {
  "use server";
  const topology = await getStatesTopology();
  const states = topology.objects.states;
  const nation = topology.objects.nation;
  const filteredStates: typeof states = {
    geometries: states.geometries.filter((geometry) => {
      const properties = geometry.properties;
      if (!properties) return false;
      if (!("name" in properties)) return false;
      const name = properties?.name;
      return !excludeStates.has(name);
    }),
    type: "GeometryCollection",
  };
  const statesFeature = topojsonClient.feature(topology, filteredStates);
  const stateBordersMesh = topojsonClient.mesh(
    topology,
    states,
    (left, right) => left !== right,
  );
  const statesOutline = topojsonClient.merge(
    topology,
    filteredStates.geometries as any,
  );
  const nationFeature = topojsonClient.feature(topology, nation);
  const projection = d3
    .geoAlbers()
    .precision(0.1)
    .fitSize([mapWidth, mapHeight], statesFeature)
    .clipExtent([
      [0, 0],
      [mapWidth, mapHeight],
    ]);

  return {
    nationFeature,
    projection,
    stateBordersMesh,
    statesFeature,
    statesOutline,
    topology,
  };
}
export type getMapData = typeof getMapData;

async function getStatesTopology() {
  "use cache";
  cacheLife("max");
  cacheTag("us-states-topology");

  const { default: topologyData } = await import("us-atlas/states-10m.json");
  return topologyData as unknown as Topology<{
    nation: GeometryCollection<{ name: string }>;
    states: GeometryCollection<{ name: string }>;
  }>;
}
type getStatesTopology = typeof getStatesTopology;
