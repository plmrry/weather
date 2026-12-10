import type { Feature, FeatureCollection, Point } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import * as d3 from "d3";
import { io } from "next/cache";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import React from "react";
import { round } from "temporal-polyfill/fns/Duration";
import * as topojsonClient from "topojson-client";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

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
      <figure className="grid aspect-square w-full p-10 outline-2 outline-lime-500">
        <svg
          className="overflow-visible outline outline-amber-500 grid-area-main"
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
    </section>
  );
}
export type RadarListPage = typeof RadarListPage;

async function StateBorders() {
  const mapData = await getMapData();

  const projection = mapData.projection;

  const geoPath = d3.geoPath(projection).digits(1);

  const nationFeature = topojsonClient.feature(
    mapData.topology,
    mapData.topology.objects.nation,
  );

  const stateBordersPath = geoPath(mapData.stateBordersMesh) ?? undefined;
  const nationPath = geoPath(nationFeature) ?? undefined;

  return (
    <>
      <path
        className="pointer-events-none fill-none stroke-current/20"
        d={stateBordersPath}
        vectorEffect="non-scaling-stroke"
      />
      <path
        className="pointer-events-none fill-none stroke-current/30"
        d={nationPath}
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

  const mapWidth = clipExtent?.at(1)?.at(0);
  const mapHeight = clipExtent?.at(1)?.at(1);

  if (!isNumber(mapWidth) || !isNumber(mapHeight)) {
    throw new Error("Invalid map dimensions");
  }

  const stations = await getUsRadarStations();

  const mappedStations = stations.features.map((stationFeature) => {
    const geometry = stationFeature.geometry;
    const [longitude, latitude] = geometry.coordinates;
    const projected = projection([longitude, latitude]);

    const [x, y] = projected ?? [NaN, NaN];

    if (!isNumber(x) || !isNumber(y)) {
      throw new Error(
        `Invalid projected coordinates: [${x}, ${y}] for original coordinates: [${longitude}, ${latitude}]`,
      );
    }

    const xPercent = (x / mapWidth) * 100;
    const yPercent = (y / mapHeight) * 100;

    const output = { latitude, longitude, stationFeature, x, xPercent, y, yPercent };

    console.debug('Mapped station:', output);
    
    return output;
  })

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
          if (index > 20) return null;

          const stationId = stationFeature.properties.id;
          const stationName = stationFeature.properties.name;

          // const voronoiCell = voronoi.cellPolygon(index);
          const voronoiCellPoints = voronoi.cellPolygon(index) ?? [];

          // const polygonPoints = [
          //   [50, 5],
          //   [60.85, 27.48],
          //   [85.22, 21.99],
          //   [14.38, 44.44],
          //   [93.88, 60.01],
          //   [99.57, 95.56],
          //   [69.53, 90.55],
          //   [50, 75],
          //   [30.47, 90.55],
          //   [30.43, 65.56],
          //   [6.12, 60.01],
          //   [25.62, 44.44],
          //   [14.78, 21.99],
          //   [39.15, 27.48],
          // ];

          const polygonPoints = voronoiCellPoints;

          const polygonString = polygonPoints
            .map(([x, y]) => `${x}% ${y}%`)
            .join(", ");

          // const polygonPoints = [
          //   "50% 5%",
          //   "60.85% 27.48%",
          //   "85.22% 21.99%",
          //   "74.38% 44.44%",
          //   "93.88% 60.01%",
          //   "69.57% 65.56%",
          //   "69.53% 90.55%",
          //   "50% 75%",
          //   "30.47% 90.55%",
          //   "30.43% 65.56%",
          //   "6.12% 60.01%",
          //   "25.62% 44.44%",
          //   "14.78% 21.99%",
          //   "39.15% 27.48%",
          // ];

          // const shapeCommands = [`from 0% 0%`];

          // const points = voronoiCell
          //   ?.map(([px, py]) => `${px}% ${py}%`)
          //   .join(", ");

          return (
            <>
              <div
                className="absolute size-full bg-emerald-500/10 [border-shape:polygon(var(--points))]"
                data-polygon-points={polygonPoints}
                data-voronoi-cell={JSON.stringify(voronoiCellPoints)}
                style={{
                  ["--points" as keyof React.CSSProperties]: `${polygonString}`,
                }}
              >
                {stationName}
              </div>
              <div
                className="absolute inset-s-(--x) inset-bs-(--y) size-6 bg-amber-500 text-white grid-area-main"
                style={{
                  ["--x" as keyof React.CSSProperties]: `${xPercent}%`,
                  ["--y" as keyof React.CSSProperties]: `${yPercent}%`,
                }}
              >
                {stationName}
              </div>
            </>
          );
        },
      )}
    </div>
    // <div className="@container-size relative block size-full overflow-visible outline outline-emerald-500 grid-area-main">
    //   {mappedStations.map(({ stationFeature, x, y }, index) => {
    //     if (x === null || y === null) return null;

    //     const stationId = stationFeature.properties.id;
    //     const stationName = stationFeature.properties.name;

    //     const voronoiCell = voronoi.cellPolygon(index);

    //     const points = voronoiCell?.map(([px, py]) => `${px},${py}`).join(" ");

    //     return <div className="size-full bg-emerald-500/10">{stationName}</div>;
    //   })}
    // </div>
  );
}

async function RadarStations() {
  const mapData = await getMapData();

  const projection = mapData.projection;

  const clipExtent = projection.clipExtent();

  console.log(clipExtent);

  const stations = await getUsRadarStations();

  const mappedStations = stations.features.map((stationFeature) => {
    const geometry = stationFeature.geometry;
    const [longitude, latitude] = geometry.coordinates;
    const projected = projection([longitude, latitude]);
    const [x, y] = projected ?? [null, null];
    return { latitude, longitude, stationFeature, x, y };
  });

  const typedArray = new Float64Array(
    mappedStations
      .flatMap(({ x, y }) => [x, y])
      .filter((v): v is number => v !== null),
  );

  const delaunay = new d3.Delaunay(typedArray);

  const voronoi = delaunay.voronoi([0, 0, mapWidth, mapHeight]);

  return (
    <>
      <svg
        className="@container-size relative block size-full overflow-visible outline outline-emerald-500 grid-area-main"
        viewBox={`0 0 ${mapWidth} ${mapHeight}`}
      >
        <defs>
          <circle
            className="fill-white stroke-none"
            id="station-circle"
            r="0.5%"
            vectorEffect="non-scaling-stroke"
          />
        </defs>
        <g id="stations-group">
          {mappedStations.map(({ stationFeature, x, y }, index) => {
            if (x === null || y === null) return null;

            const stationId = stationFeature.properties.id;
            const stationName = stationFeature.properties.name;

            const voronoiCell = voronoi.cellPolygon(index);

            const points = voronoiCell
              ?.map(([px, py]) => `${px},${py}`)
              .join(" ");

            return (
              <g
                className="fill-transparent stroke-red-500 transition-opacity duration-500 hover:opacity-100"
                data-station-id={stationId}
                data-x={x}
                data-y={y}
                key={stationId}
                style={{
                  ["--x" as keyof React.CSSProperties]: `${x}%`,
                  ["--y" as keyof React.CSSProperties]: `${y}%`,
                }}
              >
                <polygon
                  className="cursor-pointer bg-transparent stroke-white"
                  points={points}
                  vectorEffect="non-scaling-stroke"
                />
                <use
                  href="#station-circle"
                  r="0.5%"
                  vectorEffect="non-scaling-stroke"
                  x={x}
                  y={y}
                />
                <text
                  className="translate-y-[1%] [dominant-baseline:hanging] [text-anchor:middle]"
                  x={x}
                  y={y}
                >
                  {stationName}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </>
  );
}

const getUsRadarStations = React.cache(async function getUsRadarStations() {
  "use cache: remote";
  cacheLife("days");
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

  const nationFeature = topojsonClient.feature(topology, nation);

  const projection = d3
    .geoAlbers()
    .fitSize([mapWidth, mapHeight], statesFeature)
    .clipExtent([
      [0, 0],
      [mapWidth, mapHeight],
    ])
    .precision(0.1);

  return {
    nationFeature,
    projection,
    stateBordersMesh,
    statesFeature,
    topology,
  };
}
export type getMapData = typeof getMapData;

async function getStatesTopology() {
  "use cache";
  cacheLife("max");
  cacheTag("us-states-topology");

  const response = await fetch(
    "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json",
    { signal: AbortSignal.timeout(5000) },
  );
  const topologyData = (await response.json()) as Topology<{
    nation: GeometryCollection<{ name: string }>;
    states: GeometryCollection<{ name: string }>;
  }>;
  return topologyData;
}
type getStatesTopology = typeof getStatesTopology;
