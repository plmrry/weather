import React from "react";
import type { Metadata } from "next";
import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRightIcon } from "lucide-react";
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
import { pastStorms } from "./past-storms";
import { StationMap } from "./station-map";

export const metadata: Metadata = {
  description:
    "Raw NEXRAD radar from above and in 3D, with the most interesting weather from a daily scan",
  title: "Weather Café radar",
};

const maxShown = 12;

/** Where the radars are that the map has no room for. */
const farawayPlaces: Record<string, string> = {
  LPLA: "Azores",
  PGUA: "Guam",
  RKJK: "South Korea",
  RKSG: "South Korea",
  RODN: "Okinawa",
  TJUA: "Puerto Rico",
};

export default function RadarHomePage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-10 px-4 py-10">
      <header className="grid gap-2">
        <h1 className="font-mono text-4xl/tight text-balance">Weather Café</h1>
        <p className="text-white/70">
          Raw radar, straight from the antenna to your screen.{" "}
          <Explain {...nexradExplanation} />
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
          Worth a look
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
            <li className="flex items-center gap-3" key={storm.scanKey}>
              <Link className="block grow py-3" href={toFindingHref(storm)}>
                <span className="font-medium">{storm.title}</span>
                <span className="block text-sm text-white/60">
                  {storm.detail}
                </span>
              </Link>
              <Explain {...patternExplanations[storm.kind]} />
            </li>
          ))}
        </ul>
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
  const faraway = placed.filter(({ position }) => !position);

  return (
    <section aria-label="Pick a radar" className="grid gap-4">
      <NearestRadar stations={stations} />
      {map && <StationMap {...map} {...usMapSize} stations={onMap} />}
      {faraway.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-4 text-sm">
          <span className="text-white/60">Off the map:</span>
          {faraway.map(({ id, name }) => (
            <Link
              className="py-2 underline underline-offset-4 pointer-coarse:py-3"
              href={`/v3/${id}`}
              key={id}
            >
              {farawayPlaces[id] ? `${name}, ${farawayPlaces[id]}` : name}
            </Link>
          ))}
        </p>
      )}
      <Collapsible.Root>
        <Collapsible.Trigger className="group -ms-1 flex h-10 cursor-pointer items-center gap-1 rounded-md pe-2 text-sm hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white">
          <ChevronRightIcon
            aria-hidden
            className="size-4 transition-transform duration-100 group-data-panel-open:rotate-90"
          />
          All {stations.length} radars
        </Collapsible.Trigger>
        <Collapsible.Panel hiddenUntilFound>
          <ul
            className="mbs-3 columns-2 gap-4 text-sm sm:columns-3"
            role="list"
          >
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
        </Collapsible.Panel>
      </Collapsible.Root>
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
        Nothing yet. Once a day, around 5 PM Eastern, a workflow reads all the
        radars and lists what stands out here.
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
