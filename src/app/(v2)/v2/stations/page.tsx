import { io } from "next/cache";
import Link from "next/link";
import React from "react";
import { getAvailableRadarStations } from "./get-available-radar-stations";
import { RadarStationMap } from "./radar-station-map";

const archiveDays = 7;
const dayMilliseconds = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export default function RadarListPage() {
  return (
    <section
      aria-labelledby="radar-list-title"
      className="mbe-6 w-full max-w-5xl"
    >
      <h2 className="mbe-2 text-lg font-semibold" id="radar-list-title">
        U.S. NEXRAD stations
      </h2>
      <React.Suspense fallback={<RadarStationList fallback />} name="RadarList">
        <RadarStationList />
      </React.Suspense>
    </section>
  );
}
export type RadarListPage = typeof RadarListPage;

async function RadarStationList(props: { fallback?: boolean }) {
  if (props.fallback) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Loading radar stations…
      </p>
    );
  }

  await io();
  const today = new Date().setUTCHours(0, 0, 0, 0);
  const start = today - archiveDays * dayMilliseconds;
  const dates = Array.from(
    { length: archiveDays },
    (_, index) => new Date(start + index * dayMilliseconds),
  );
  const stations = await getAvailableRadarStations(dates).catch(
    (error: unknown) => {
      console.error("Radar station list failed:", error);
      return null;
    },
  );
  const dateRange = dateFormat.formatRange(start, today - dayMilliseconds);

  return (
    <>
      <p className="mbe-4 text-sm text-muted-foreground">
        Level II archive for {dateRange} UTC
      </p>
      {stations === null ? (
        <p>Couldn't load the radar station list.</p>
      ) : stations.length === 0 ? (
        <p>No stations had archived data in this period.</p>
      ) : (
        <>
          <p className="mbe-2 text-sm">
            {stations.length} {stations.length === 1 ? "station" : "stations"}
          </p>
          <React.Suspense
            fallback={<RadarStationMap fallback stations={stations} />}
            name="RadarStationMap"
          >
            <RadarStationMap stations={stations} />
          </React.Suspense>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="list">
            {stations.map((station) => (
              <li key={station.id}>
                <Link
                  className="flex h-full items-baseline gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm hover:bg-accent"
                  href={`/v2/stations/${station.id}`}
                >
                  <span className="font-semibold">
                    {station.name}: {station.id}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
