import type {
  GeometryCollection,
  GeometryObject,
  MultiPolygon,
  Polygon,
  Topology,
} from "topojson-specification";
import * as d3 from "d3";
import * as geoJson from "geojson";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import React from "react";
import * as topojsonClient from "topojson-client";
import * as topojsonServer from "topojson-server";
import type { getAvailableRadarStations } from "../src/app/(v2)/v2/stations/get-available-radar-stations";

type RadarStations = Awaited<ReturnType<getAvailableRadarStations>>;
type ProjectedRadarStations = ReturnType<typeof projectRadarStations>;

const mapWidth = 960;
const mapHeight = 575;
const insetWidth = 140;
const insetHeight = 56;

const insets = [
  { fips: "02", name: "Alaska" },
  { fips: "15", name: "Hawaii" },
  { fips: "66", name: "Guam" },
  { fips: "72", name: "Puerto Rico" },
];

export async function RadarStationMap(props: {
  fallback?: boolean;
  stations: RadarStations;
}) {
  if (props.fallback) {
    return (
      <p className="mbe-4 text-sm text-muted-foreground" role="status">
        Loading radar map…
      </p>
    );
  }

  const { nation, states, topology } = await getRadarMapTopology();

  // const nationFeature = topojsonClient.feature(
  //   topology,
  //   nation,
  // ) as geoJson.FeatureCollection;

  const excludeStates = new Set([
    "Alaska",
    "American Samoa",
    "Commonwealth of the Northern Mariana Islands",
    "Guam",
    "Hawaii",
    "Puerto Rico",
    "United States Virgin Islands",
  ]);

  // const selectedStates = geoJson.parse(
  //   states.geometries.map((state) => state),
  //   {

  //   }
  // )

  // console.log("selectedStates", { selectedStates, states });

  // const stateGeometries = states.geometries;

  // const stateGeometriesFiltered = stateGeometries.filter(
  //   (geometry: GeometryObject<{ name?: string }>) => {
  //     if (!geometry.properties) return false;
  //     if (!("name" in geometry.properties)) return false;
  //     if (!geometry.properties.name) return false;
  //     return !excludeStates.has(geometry.properties?.name);
  //   },
  // );

  // const collator = new Intl.Collator("en", {
  //   numeric: false,
  // });

  // const filteredStates: geoJson.GeometryCollection<
  //   geoJson.MultiPolygon | geoJson.Polygon
  // > = {
  //   geometries: states.geometries
  //     .filter((geometry): geometry is geoJson.GeometryObject => {
  //       if (!geometry.properties) return false;
  //       if (!("name" in geometry.properties)) return false;
  //       if (!geometry.properties.name) return false;
  //       return !excludeStates.has(geometry.properties?.name);
  //     })
  //     .toSorted((a, b) =>
  //       collator.compare(a.properties.name, b.properties.name),
  //     ),
  //   type: "GeometryCollection",
  // };

  // console.log(
  //   "filteredStates",
  //   filteredStates.geometries
  //     .map((geometry) => geometry.properties as any)
  //     .map((d) => d.name)
  //     .toSorted(),
  // );

  // console.log("what", {
  //   filteredStates,
  //   topojsonServer: topojsonServer.topology,
  // });

  // const topology = topojsonServer.topology({ states: stateGeometriesFiltered });

  const filteredStates: typeof states = {
    geometries: states.geometries.filter((geometry) => {
      const properties = geometry.properties;
      return (
        properties != null &&
        "name" in properties &&
        typeof properties.name === "string" &&
        !excludeStates.has(properties.name)
      );
    }),
    type: "GeometryCollection",
  };
  const statesFeature = topojsonClient.feature(topology, filteredStates);

  const stateBorders = topojsonClient.mesh(
    topology,
    filteredStates,
    (left, right) => left !== right,
  );

  const projection = d3.geoAlbers().fitExtent(
    [
      [18, 18],
      [mapWidth - 18, mapHeight - 18],
    ],
    statesFeature,
  );

  const geoPath = d3.geoPath(projection).digits(1);

  const stateBordersPath = geoPath(stateBorders);

  return (
    <figure
      aria-label="U.S. NEXRAD radar station map"
      className="mbe-4 overflow-hidden rounded-lg border border-border bg-background"
    >
      <svg
        aria-label="Radar stations in the 50 states"
        className="block w-full"
        role="group"
        viewBox={`0 0 ${mapWidth} ${mapHeight}`}
      >
        <path
          className="pointer-events-none fill-none stroke-current/30"
          d={stateBordersPath ?? undefined}
          vectorEffect="non-scaling-stroke"
        />
        {/* {stateBorders && (
          <path
            className="pointer-events-none fill-none stroke-current/30"
            d={geoPath(stateBorders) ?? undefined}
            vectorEffect="non-scaling-stroke"
          />
        )} */}
      </svg>
      <div className="grid grid-cols-2 gap-2 border-bs border-border p-3">
        {/* {insets.map((inset) => {
          const land = stateFeatures.features.find(
            (state) => state.id === inset.fips,
          );
          if (!land) return null;
          const projection = d3.geoMercator().fitExtent(
            [
              [8, 4],
              [insetWidth - 8, insetHeight - 4],
            ],
            land,
          );
          const path = d3.geoPath(projection).digits(1);

          return (
            <figure
              className="rounded-md border border-border bg-card p-2 sm:w-36"
              key={inset.fips}
            >
              <figcaption className="text-xs">{inset.name}</figcaption>
              <svg
                aria-label={`${inset.name} radar stations`}
                className="block w-full"
                role="group"
                viewBox={`0 0 ${insetWidth} ${insetHeight}`}
              >
                <path
                  className="pointer-events-none fill-none stroke-current/30"
                  d={path(land) ?? undefined}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </figure>
          );
        })} */}
      </div>
    </figure>
  );
}
export type RadarStationMap = typeof RadarStationMap;

function projectRadarStations(props: {
  projection: d3.GeoProjection;
  stations: RadarStations;
}) {
  return props.stations.flatMap((station) => {
    const position = props.projection(station.coordinates);
    return position === null ? [] : [{ ...station, position }];
  });
}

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
