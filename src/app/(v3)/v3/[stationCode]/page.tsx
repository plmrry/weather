import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getUsRadarStations } from "#/app/(v2)/v2/get-us-radar-stations";
import { isStationCode } from "#/nexrad/archive";
import { getSiteLines } from "../get-site-lines";
import { Explorer } from "./explorer";
import { LoadingIndicator } from "./loading-indicator";

export async function generateMetadata(
  props: PageProps<"/v3/[stationCode]">,
): Promise<Metadata> {
  const { stationCode } = await props.params;
  const station = await findStation(stationCode);
  return {
    description: "Raw NEXRAD Level II radar data from every angle",
    title: station ? `${station.name} radar` : "Radar",
  };
}

export default function ExplorerPage(props: PageProps<"/v3/[stationCode]">) {
  return (
    <main className="flex h-[calc(100dvh-3.5rem)] flex-col sideways:h-auto sideways:min-h-[calc(100dvh-3.5rem)]">
      <React.Suspense
        fallback={
          <div className="relative grow">
            <LoadingIndicator state="empty" />
          </div>
        }
        name="ExplorerPage"
      >
        <Station params={props.params} />
      </React.Suspense>
    </main>
  );
}
export type ExplorerPage = typeof ExplorerPage;

async function Station(props: { params: Promise<{ stationCode: string }> }) {
  const { stationCode } = await props.params;
  const station = await findStation(stationCode);
  if (!station) notFound();

  const [longitude, latitude] = station.coordinates;
  // A radar without borders is still useful, so the map may fail quietly.
  const lines = await getSiteLines(longitude, latitude).catch(
    (error: unknown) => {
      console.error("Site lines failed:", error);
      return { counties: [], states: [] };
    },
  );

  return (
    <>
      <Explorer key={station.id} lines={lines} station={station.id}>
        <Title code={station.id} name={station.name} />
      </Explorer>
    </>
  );
}

function Title(props: { code?: string; name: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <h1 className="min-w-0 truncate text-lg font-medium">{props.name}</h1>
      <span className="font-mono text-sm text-white/60 max-sm:hidden sideways:hidden">
        {props.code}
      </span>
    </div>
  );
}

async function findStation(stationCode: string) {
  if (!isStationCode(stationCode)) return undefined;
  const stations = await getUsRadarStations();
  return stations.find(({ id }) => id === stationCode);
}
