import * as d3 from "d3";
import { cacheLife } from "next/cache";
import Link from "next/link";
import React from "react";
import { feature, mesh } from "topojson-client";
import type { getAvailableRadarStations } from "./get-available-radar-stations";

type RadarStations = Awaited<ReturnType<getAvailableRadarStations>>;
type ProjectedRadarStations = ReturnType<typeof projectRadarStations>;

const mapWidth = 960;
const mapHeight = 575;
const insetWidth = 140;
const insetHeight = 56;
const territoryInsets = [
  { fips: "72", name: "Puerto Rico", stationId: "TJUA" },
  { fips: "66", name: "Guam", stationId: "PGUA" },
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

  const map = await getRadarMapTopology().catch((error: unknown) => {
    console.error("Radar station map failed:", error);
    return null;
  });
  if (map === null) {
    return <p className="mbe-4 text-sm">Couldn’t load the radar map.</p>;
  }

  const { nation, states, topology } = map;
  const stateFeatures = feature(topology, states);
  const projection = d3.geoAlbersUsa().fitExtent(
    [
      [18, 18],
      [mapWidth - 18, mapHeight - 18],
    ],
    stateFeatures,
  );
  const path = d3.geoPath(projection).digits(1);
  const stateBorders = mesh(
    topology,
    states as Parameters<typeof mesh>[1],
    (left, right) => left !== right,
  );
  const stateStations = projectRadarStations({
    projection,
    stations: props.stations.filter(
      (station) =>
        !territoryInsets.some((inset) => inset.stationId === station.id),
    ),
  });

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
        <RadarMapLayers
          height={mapHeight}
          landPath={path(feature(topology, nation))}
          stateBordersPath={path(stateBorders)}
          stations={stateStations}
          width={mapWidth}
        />
      </svg>
      <div className="grid grid-cols-2 gap-2 border-bs border-border p-3 sm:flex sm:justify-end">
        {territoryInsets.map((inset) => {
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
                <RadarMapLayers
                  height={insetHeight}
                  landPath={path(land)}
                  stations={projectRadarStations({
                    projection,
                    stations: props.stations.filter(
                      (station) => station.id === inset.stationId,
                    ),
                  })}
                  width={insetWidth}
                />
              </svg>
            </figure>
          );
        })}
      </div>
    </figure>
  );
}
export type RadarStationMap = typeof RadarStationMap;

function RadarMapLayers(props: {
  height: number;
  landPath: null | string;
  stateBordersPath?: null | string;
  stations: ProjectedRadarStations;
  width: number;
}) {
  const landId = React.useId();
  const clipId = `${landId}-clip`;
  const clipPath = `url(#${clipId})`;
  const voronoi = d3.Delaunay.from(
    props.stations,
    (station) => station.position[0],
    (station) => station.position[1],
  ).voronoi([0, 0, props.width, props.height]);
  const boundaries = d3.pathRound(1);
  voronoi.render(boundaries);
  const boundariesPath = boundaries.toString();

  return (
    <>
      <defs>
        <clipPath id={clipId}>
          <use href={`#${landId}`} />
        </clipPath>
      </defs>
      <path
        className="fill-muted stroke-muted-foreground/70"
        d={props.landPath ?? undefined}
        id={landId}
        vectorEffect="non-scaling-stroke"
      />
      {boundariesPath && (
        <path
          aria-hidden="true"
          className="pointer-events-none fill-none stroke-sky-300/75"
          clipPath={clipPath}
          d={boundariesPath}
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {props.stateBordersPath && (
        <path
          className="pointer-events-none fill-none stroke-muted-foreground/70"
          d={props.stateBordersPath}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {props.stations.map((station, index) => {
        const cell = d3.pathRound(1);
        voronoi.renderCell(index, cell);
        const [x, y] = station.position;
        const labelOnLeft = x > props.width - 48;

        return (
          <Link
            aria-label={`${station.id} ${station.name}`}
            className="group/radar-cell"
            href={`/v2/station/${station.id}`}
            key={station.id}
          >
            <path
              aria-hidden="true"
              className="cursor-pointer fill-transparent"
              clipPath={clipPath}
              d={cell.toString() || undefined}
            />
            <circle
              className="cursor-pointer fill-sky-300 stroke-background"
              cx={x.toFixed(1)}
              cy={y.toFixed(1)}
              r={4.5}
            >
              <title>{`${station.id} · ${station.name}`}</title>
            </circle>
            <text
              aria-hidden="true"
              className="pointer-events-none invisible fill-foreground stroke-background text-sm font-semibold group-hover/radar-cell:visible group-focus-visible/radar-cell:visible"
              dominantBaseline="central"
              paintOrder="stroke"
              strokeWidth={3}
              textAnchor={labelOnLeft ? "end" : "start"}
              x={x + (labelOnLeft ? -8 : 8)}
              y={y}
            >
              {station.id}
            </text>
          </Link>
        );
      })}
    </>
  );
}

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

  const response = await fetch(
    "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json",
    { signal: AbortSignal.timeout(5000) },
  );
  if (!response.ok) {
    throw new Error(`State boundary request failed: ${response.status}`);
  }

  const topology = (await response.json()) as Parameters<typeof mesh>[0];
  const { nation, states } = topology.objects;
  if (
    nation?.type !== "GeometryCollection" ||
    states?.type !== "GeometryCollection"
  ) {
    throw new Error("Unexpected state boundary response.");
  }

  return { nation, states, topology };
}
