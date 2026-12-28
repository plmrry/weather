import React from "react";
import type { Metadata } from "next";
import * as d3 from "d3";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import * as topojsonClient from "topojson-client";
import { getUsRadarStations } from "#/app/(v2)/v2/get-us-radar-stations";
import {
  patternLabels,
  readFindingsReport,
  toFindingHref,
} from "#/nexrad/findings";
import { Explain } from "./explain";
import { patternExplanations } from "./explanations";
import {
  getUsMap,
  getUsMapTopology,
  projectToUsMap,
  usMapSize,
} from "./get-us-map";
import { LocalTime } from "./local-time";
import { NearestRadar } from "./nearest-radar";
import { StationMapClient } from "./station-map-client";

type Stations = Awaited<ReturnType<getUsRadarStations>>;

export const metadata: Metadata = {
  description:
    "Raw NEXRAD radar from above and in 3D, with the most interesting weather from a daily scan",
  title: "Weather Café radar",
};

const maxShown = 12;

export default function RadarHomePage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-10 px-4 pbs-20 pbe-40">
      <section aria-label="Geolocation">
        <React.Suspense name="Geolocation">
          <Stations>
            {(stations) => <NearestRadar stations={stations} />}
          </Stations>
        </React.Suspense>
      </section>

      <section aria-label="Radar Station Map Legacy">
        <React.Suspense name="StationMapLegacy">
          <StationMapLegacy />
        </React.Suspense>
      </section>

      <section aria-label="Radar Station Map v2">
        <React.Suspense name="StationMapV2">
          <Stations>
            {(stations) => <StationMap stations={stations} />}
          </Stations>
        </React.Suspense>
      </section>

      <section aria-label="All Radar Stations">
        <React.Suspense name="StationList">
          <Stations>
            {(stations) => <StationList stations={stations} />}
          </Stations>
        </React.Suspense>
      </section>

      <section aria-label="Interesting Storms">
        <h2 className="text-xl font-medium">Interesting Storms</h2>
        <React.Suspense
          fallback={<p className="mbs-2 text-sm">Loading findings…</p>}
          name="Findings"
        >
          <Findings />
        </React.Suspense>
      </section>
    </main>
  );
}
export type RadarHomePage = typeof RadarHomePage;

async function Stations({
  children,
}: {
  children: (stations: Stations) => React.ReactNode;
}) {
  const stations = await getUsRadarStations();
  if (!stations)
    return <p className="text-sm">Could not load radar station data.</p>;
  return children(stations);
}

async function StationMap({ stations }: { stations: Stations }) {
  const topology = await getUsMapTopology();

  const { nation, states } = topology.objects;

  const nationFeature = topojsonClient.feature(topology, nation);

  const stateBordersMesh = topojsonClient.mesh(
    topology,
    states,
    (left, right) => left !== right,
  );

  const coastMesh = topojsonClient.mesh(topology, nation);

  const projection = d3.geoAlbersUsa().precision(0);
  // .fitExtent(
  //   [
  //     [0, 0],
  //     [100, 100],
  //   ],
  //   nationFeature,
  // );

  const pathGenerator = d3.geoPath(projection).digits(0);

  const bounds = pathGenerator.bounds(nationFeature);

  const top = Math.round(bounds[0][1]);
  const left = Math.round(bounds[0][0]);

  const width = Math.round(bounds[1][0] - bounds[0][0]);
  const height = Math.round(bounds[1][1] - bounds[0][1]);

  projection.fitSize([width, height], nationFeature);

  const bordersPath = pathGenerator(stateBordersMesh);
  const coastPath = pathGenerator(coastMesh);

  const stationsProjected = stations.map((station) => {
    const projected = projection(station.coordinates);
    const [x, y] = projected ?? [0, 0];
    const xPercent = Math.round(((x - left) / width) * 100);
    const yPercent = Math.round(((y - top) / height) * 100);
    return {
      ...station,
      projected,
      x,
      xPercent,
      y,
      yPercent,
    };
  });

  const voronoi = d3.Delaunay.from(
    stationsProjected,
    (d) => d.x ?? 0,
    (d) => d.y ?? 0,
  ).voronoi([bounds[0][0], bounds[0][1], bounds[1][0], bounds[1][1]]);

  const voronoiCells = stationsProjected.map((station, i) => ({
    station,
    voronoiPath: voronoi.renderCell(i),
    voronoiPolygon: voronoi.cellPolygon(i),
  }));

  return (
    <>
      <div className="relative touch-pan-y overflow-visible select-none">
        <svg
          className="block overflow-visible fill-none"
          viewBox={`${left} ${top} ${width} ${height}`}
        >
          <g data-borders>
            <path
              className="stroke-white/20"
              style={{
                d: `path("${bordersPath}")`,
                vectorEffect: "non-scaling-stroke",
              }}
            />
          </g>
          <g data-coast>
            <path
              className="stroke-white/50"
              style={{
                d: `path("${coastPath}")`,
                vectorEffect: "non-scaling-stroke",
              }}
            />
          </g>
        </svg>
        {/* <div
          style={{
            borderShape: `path("${bordersPath}")`,
            outline: "2px solid white",
          }}
        ></div> */}
        {voronoiCells.map((cell) => {
          if (!cell.voronoiPolygon) return null;

          const points = cell.voronoiPolygon
            .map(([x, y]) => {
              const px = ((x - left) / width) * 100;
              const py = ((y - top) / height) * 100;

              return `${px}% ${py}%`;
            })
            .join(", ");

          return (
            <Link
              className="group absolute inset-0"
              // className="group absolute inset-0 outline-2 outline-transparent hover:outline-green-500/40"
              href={`/v3/${cell.station.id}`}
              key={cell.station.id}
              prefetch="navigation"
              style={{
                borderShape: `polygon(${points})`,
              }}
            >
              <div
                className="absolute size-1 -translate-1/2 bg-white group-hover:size-6 group-hover:bg-amber-300"
                style={{
                  borderShape: `circle(5px)`,
                  insetBlockStart: `${cell.station.yPercent}%`,
                  insetInlineStart: `${cell.station.xPercent}%`,
                }}
              ></div>
              <div
                className="invisible absolute -translate-x-1/2 translate-y-[calc(-100%-1rem)] rounded-md bg-amber-300 px-2 py-1 text-sm whitespace-nowrap text-black group-hover:visible group-hover:z-10"
                style={{
                  insetBlockStart: `${cell.station.yPercent}%`,
                  insetInlineStart: `${cell.station.xPercent}%`,
                }}
              >
                {cell.station.name.replace(/,(\w)/, `, $1`)}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

async function StationList({ stations }: { stations: Stations }) {
  return (
    <>
      <h2 className="text-lg">All {stations.length} Radar Stations</h2>
      <ul
        className="mbs-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3"
        role="list"
      >
        {stations
          .toSorted((left, right) => left.name.localeCompare(right.name))
          .map((station) => (
            <Link
              className="block cursor-pointer hover:underline"
              href={`/v3/${station.id}`}
              key={station.id}
              prefetch="navigation"
            >
              {station.name}{" "}
              <span className="font-mono text-xs text-white/50">
                {station.id}
              </span>
            </Link>
          ))}
      </ul>
    </>
  );
}

async function Findings() {
  await io();
  const report = await readFindingsReport().catch((error: unknown) => {
    console.error("Findings failed:", error);
    return null;
  });
  if (!report) {
    return <p className="mbs-2 text-sm text-white/70">Nothing yet.</p>;
  }

  return (
    <>
      <p className="mbs-1 text-sm text-white/60">
        {report.radarsRead} radars checked{" "}
        <LocalTime timestamp={report.finishedAt} />.
      </p>
      {report.findings.length === 0 && (
        <p className="mbs-3 text-sm">A quiet moment: nothing stood out.</p>
      )}
      <ul className="mbs-3 divide-y divide-white/15" role="list">
        {report.findings.slice(0, maxShown).map((finding) => (
          <li
            className="flex items-center gap-3"
            key={`${finding.scanKey}:${finding.kind}:${finding.azimuth}`}
          >
            <Link className="block grow py-3" href={toFindingHref(finding)}>
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium">
                  {patternLabels[finding.kind]}
                </span>
                <span className="shrink-0 text-sm text-white/60">
                  <LocalTime timestamp={finding.timestamp} />
                </span>
              </span>
              <span className="block text-sm text-white/60">
                {finding.stationName}. {finding.detail}.
              </span>
            </Link>
            <Explain {...patternExplanations[finding.kind]} />
          </li>
        ))}
      </ul>
    </>
  );
}

async function StationMapLegacy() {
  const [stations, map] = await Promise.all([
    getUsRadarStations().catch(async (error: unknown) => {
      console.error("Radar station catalog failed:", error);
      // Try again when somebody visits, so a build never saves the failure.
      await io();
      return getUsRadarStations().catch(() => null);
    }),
    getUsMap().catch((error: unknown) => {
      console.error("US map failed:", error);
      return null;
    }),
  ]);
  if (!stations) return <p className="text-sm">Couldn’t load the radars.</p>;

  const placed = stations.map(({ coordinates, id, name }) => ({
    id,
    name,
    position: projectToUsMap(coordinates),
  }));

  const onMap = placed.flatMap(({ id, name, position }) =>
    position
      ? [{ id, name, x: Math.round(position[0]), y: Math.round(position[1]) }]
      : [],
  );

  return (
    <StationMapClient
      {...map}
      {...usMapSize}
      borders={map?.borders ?? ""}
      coast={map?.coast ?? ""}
      stations={onMap}
    />
  );
}
