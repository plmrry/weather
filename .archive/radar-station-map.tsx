import type {
  GeometryCollection,
  GeometryObject,
  MultiPolygon,
  Polygon,
  Topology,
} from "topojson-specification";
import * as d3 from "d3";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import React from "react";
import * as topojsonClient from "topojson-client";
import type { getAvailableRadarStations } from "./get-available-radar-stations";

type RadarStations = Awaited<ReturnType<getAvailableRadarStations>>;
type ProjectedRadarStations = ReturnType<typeof projectRadarStations>;

const aspectRatio = 1.55 / 1;
const mapWidth = 100;
const mapHeight = mapWidth / aspectRatio;

const insets = ["Alaska", "Hawaii", "Guam", "Puerto Rico"];

export async function RadarStationMap(props: {
  fallback?: boolean;
  stations: RadarStations;
}) {
  if (props.fallback) {
    return (
      <p className="text-muted-foreground mbe-4 text-sm" role="status">
        Loading radar map…
      </p>
    );
  }

  const { nation, states, topology } = await getRadarMapTopology();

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
    <section>
      <figure
        className="grid aspect-(--aspect) w-full p-10 outline-2 outline-lime-500"
        style={{ ["--aspect" as keyof React.CSSProperties]: aspectRatio }}
      >
        <svg
          className="overflow-visible outline-8 outline-amber-500 grid-area-main"
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
        >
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
        </svg>
        <svg
          className="overflow-visible outline-2 outline-blue-500 grid-area-main"
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
        />
        <div className="relative size-full outline-2 outline-pink-500 grid-area-main">
          {props.stations.map((station) => {
            const [longitude, latitude] = station.coordinates;
            return (
              <div
                className="absolute size-2 rounded-full bg-white"
                data-code={station.id}
                data-latitude={latitude}
                data-longitude={longitude}
                data-name={station.name}
                key={station.id}
              ></div>
            );
          })}
        </div>
      </figure>
      <div className="border-border grid grid-cols-2 gap-2 border-bs p-3">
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
    </section>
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
