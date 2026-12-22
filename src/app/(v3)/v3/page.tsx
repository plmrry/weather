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
import { LocalTime } from "./local-time";
import { NearestRadar } from "./nearest-radar";
import { pastStorms } from "./past-storms";

export const metadata: Metadata = {
  description:
    "Raw NEXRAD radar from above, in slices and in 3D, with the most interesting weather right now",
  title: "Weather Café radar",
};

const maxShown = 12;

export default function RadarHomePage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-10 px-4 py-10">
      <header className="grid gap-2">
        <h1 className="font-mono text-4xl/tight text-balance">
          ☕ Weather Café
        </h1>
        <p className="text-white/70">
          Raw radar, straight from the antenna to your screen.
        </p>
      </header>

      <React.Suspense
        fallback={<p className="text-sm">Loading radars…</p>}
        name="StationPicker"
      >
        <StationPicker />
      </React.Suspense>

      <section aria-labelledby="now-title">
        <h2 className="text-xl font-medium" id="now-title">
          Worth a look right now
        </h2>
        <React.Suspense
          fallback={<p className="mbs-2 text-sm">Loading findings…</p>}
          name="Findings"
        >
          <Findings />
        </React.Suspense>
      </section>

      <section aria-labelledby="past-title">
        <h2 className="text-xl font-medium" id="past-title">
          Storms to remember
        </h2>
        <ul className="mbs-3 divide-y divide-white/15" role="list">
          {pastStorms.map((storm) => (
            <li key={storm.scanKey}>
              <Link className="block py-3" href={toFindingHref(storm)}>
                <span className="font-medium">{storm.title}</span>
                <span className="block text-sm text-white/60">
                  {storm.detail}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
export type RadarHomePage = typeof RadarHomePage;

async function StationPicker() {
  const stations = await getUsRadarStations().catch((error: unknown) => {
    console.error("Radar station catalog failed:", error);
    return null;
  });
  if (!stations) return <p className="text-sm">Couldn’t load the radars.</p>;

  const sorted = stations.toSorted((left, right) =>
    left.name.localeCompare(right.name),
  );
  return (
    <section aria-label="Pick a radar" className="grid gap-4">
      <NearestRadar stations={stations} />
      <details className="group">
        <summary className="cursor-pointer text-sm underline underline-offset-4">
          All {stations.length} radars
        </summary>
        <ul className="mbs-3 columns-2 gap-4 text-sm sm:columns-3" role="list">
          {sorted.map((station) => (
            <li key={station.id}>
              <Link className="block py-2" href={`/v3/${station.id}`}>
                {station.name}{" "}
                <span className="font-mono text-xs text-white/50">
                  {station.id}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </details>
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
    return (
      <p className="mbs-2 text-sm text-white/70">
        Nothing yet. Every half hour a workflow reads all the radars and lists
        what stands out here.
      </p>
    );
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
          <li key={`${finding.scanKey}:${finding.kind}:${finding.azimuth}`}>
            <Link className="block py-3" href={toFindingHref(finding)}>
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
          </li>
        ))}
      </ul>
    </>
  );
}
