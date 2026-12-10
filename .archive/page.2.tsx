import type {
  GeometryCollection,
  GeometryObject,
  MultiPolygon,
  Polygon,
  Topology,
} from "topojson-specification";
import * as d3 from "d3";
import { io } from "next/cache";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import React from "react";
import * as topojsonClient from "topojson-client";
import { getAvailableRadarStations } from "./get-available-radar-stations";

const archiveDays = 7;
const dayMilliseconds = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const aspectRatio = 1.55 / 1;
const mapWidth = 100;
const mapHeight = mapWidth / aspectRatio;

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
        className="grid aspect-(--aspect) w-full p-10 outline-2 outline-lime-500"
        style={{ ["--aspect" as keyof React.CSSProperties]: aspectRatio }}
      >
        <svg
          className="overflow-visible outline-8 outline-amber-500 grid-area-main"
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
        >
          <React.Suspense name="StateBorders">
            <StateBorders />
          </React.Suspense>
        </svg>
        <div>
          <React.Suspense name="RadarStations">
            <RadarStations />
          </React.Suspense>
        </div>
      </figure>
      {/* <React.Suspense fallback={<RadarStationList fallback />} name="RadarList">
        <RadarStationList />
      </React.Suspense> */}
    </section>
  );
}
export type RadarListPage = typeof RadarListPage;

async function RadarStations() {
  const stations = await getAvailableRadarStations();
  return (
    <>
      {stations.map((station) => (
        <circle className="fill-current" key={station.id} r={1} />
      ))}
    </>
  );
}
type RadarStations = typeof RadarStations;

async function StateBorders() {
  const { nation, states, topology } = await getRadarMapTopology();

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

  const stateBorders = topojsonClient.mesh(
    topology,
    states,
    (left, right) => left !== right,
  );

  const projection = d3
    .geoAlbers()
    .fitWidth(100, statesFeature)
    .clipExtent([
      [0, 0],
      [100, 100 / aspectRatio],
    ]);

  const geoPath = d3.geoPath(projection).digits(1);

  const nationFeature = topojsonClient.feature(topology, nation);
  const stateBordersPath = geoPath(stateBorders) ?? undefined;
  const nationPath = geoPath(nationFeature) ?? undefined;

  return (
    <>
      <path
        className="pointer-events-none fill-none stroke-current/30"
        d={stateBordersPath ?? undefined}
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

async function getRadarMapTopology() {
  "use cache";
  cacheLife("max");
  cacheTag("us-map-topology");
  const response = await fetch(
    "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json",
    { signal: AbortSignal.timeout(5000) },
  );
  const topology = (await response.json()) as Topology;
  const nation = topology.objects.nation as GeometryCollection<{
    name: string;
  }>;
  const states = topology.objects.states as GeometryCollection<{
    name: string;
  }>;
  return { nation, states, topology };
}
