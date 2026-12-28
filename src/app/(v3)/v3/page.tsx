import React from "react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { getUsRadarStations } from "#/app/(v2)/v2/get-us-radar-stations";
import {
  patternLabels,
  readFindingsReport,
  toFindingHref,
} from "#/nexrad/findings";
import { Explain } from "./explain";
import { nexradExplanation, patternExplanations } from "./explanations";
import { getUsMap, projectToUsMap, usMapSize } from "./get-us-map";
import { LocalTime } from "./local-time";
import { NearestRadar } from "./nearest-radar";
import { StationMap } from "./station-map";

export const metadata: Metadata = {
  description:
    "Raw NEXRAD radar from above and in 3D, with the most interesting weather from a daily scan",
  title: "Weather Café radar",
};

const maxShown = 12;

export default function RadarHomePage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-10 px-4 pbs-20 pbe-40">
      <header className="grid gap-2">
        <h1 className="font-mono text-4xl/tight text-balance">Weather Café</h1>
        <p className="text-white/70">
          NOAA NEXRAD radar data. <Explain {...nexradExplanation} />
        </p>
      </header>

      <React.Suspense
        fallback={<p className="text-sm">Loading radars…</p>}
        name="StationPicker"
      >
        <StationPicker />
      </React.Suspense>

      <section aria-labelledby="findings-title">
        <h2 className="text-xl font-medium" id="findings-title">
          Interesting Storms
        </h2>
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

async function StationPicker() {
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

  const sorted = stations.toSorted((left, right) =>
    left.name.localeCompare(right.name),
  );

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
    <section aria-label="Pick a radar" className="grid gap-4">
      <NearestRadar stations={stations} />
      {map && <StationMap {...map} {...usMapSize} stations={onMap} />}
      <h2 className="text-lg">All {stations.length} radars</h2>
      <ul className="mbs-3 columns-2 gap-4 text-sm sm:columns-3" role="list">
        {sorted.map((station) => (
          <li key={station.id}>
            <Link
              className="block py-2 pointer-coarse:py-3"
              href={`/v3/${station.id}`}
            >
              {station.name}{" "}
              <span className="font-mono text-xs text-white/50">
                {station.id}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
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
        <LocalTime timestamp={report.finishedAt} />. Simple rules picked these,
        so they are not warnings.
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
