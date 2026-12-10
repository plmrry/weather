import type { Feature, FeatureCollection, Point } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import * as d3 from "d3";
import { io } from "next/cache";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import React from "react";
import * as topojsonClient from "topojson-client";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const mapWidth = 100;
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
      <figure
        className="grid aspect-square w-full p-10 outline-2 outline-lime-500"
        // style={{ ["--aspect" as keyof React.CSSProperties]: aspectRatio }}
      >
        <svg
          className="overflow-visible outline outline-amber-500 grid-area-main"
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
        >
          <React.Suspense name="StateBorders">
            <StateBorders />
          </React.Suspense>
        </svg>
        <div className="relative size-full overflow-hidden outline outline-fuchsia-500 grid-area-main">
          <React.Suspense name="RadarStations">
            <RadarStations />
          </React.Suspense>
        </div>
      </figure>
    </section>
  );
}
export type RadarListPage = typeof RadarListPage;

async function StateBorders() {
  const { stateBordersMesh, statesFeature, topology } = await getMapData();

  const projection = d3
    .geoAlbers()
    .fitSize([100, 100], statesFeature)
    .clipExtent([
      [0, 0],
      [100, 100],
    ]);

  const geoPath = d3.geoPath(projection).digits(1);

  const nationFeature = topojsonClient.feature(
    topology,
    topology.objects.nation,
  );

  const stateBordersPath = geoPath(stateBordersMesh) ?? undefined;
  const nationPath = geoPath(nationFeature) ?? undefined;

  return (
    <>
      <path
        className="pointer-events-none fill-none stroke-current/30"
        d={stateBordersPath}
        vectorEffect="non-scaling-stroke"
      />
      <path
        className="pointer-events-none fill-none stroke-current"
        d={nationPath}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}
type StateBorders = typeof StateBorders;

async function RadarStations() {
  const mapData = await getMapData();

  const projection = d3
    .geoAlbers()
    .fitSize([100, 100], mapData.statesFeature)
    .clipExtent([
      [0, 0],
      [100, 100],
    ]);

  const stations = await getUsRadarStations();

  return (
    <>
      {stations.features.map((stationFeature) => {
        const stationId = stationFeature.properties.id;
        const stationName = stationFeature.properties.name;
        const geometry = stationFeature.geometry;
        const [longitude, latitude] = geometry.coordinates;
        const projected = projection([longitude, latitude]);
        if (!projected) return null;
        const [x, y] = projected;
        return (
          <div
            className="absolute inset-s-(--x) inset-bs-(--y)"
            data-latitude={latitude}
            data-longitude={longitude}
            data-station-id={stationId}
            data-station-name={stationName}
            key={stationId}
            style={{
              ["--x" as keyof React.CSSProperties]: `${x}%`,
              ["--y" as keyof React.CSSProperties]: `${y}%`,
            }}
          >
            <div className="size-2 -translate-1/2 rounded-full bg-white" />
            <div className="-translate-x-1/2 text-xs opacity-0 aria-current:opacity-100">
              {stationName}
            </div>
          </div>
        );
      })}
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

  return { nationFeature, stateBordersMesh, statesFeature, topology };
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
