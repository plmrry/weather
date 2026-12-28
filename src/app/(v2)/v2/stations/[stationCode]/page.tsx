import React from "react";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Temporal } from "temporal-polyfill";
import { getUsRadarStations } from "../../get-us-radar-stations";
import { getRecentNexradFiles } from "./get-recent-nexrad-files";

const scanDateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});

export default function StationPage(
  props: PageProps<"/v2/stations/[stationCode]">,
) {
  return (
    <section aria-label="Radar station" className="mbe-6 w-full max-w-5xl">
      <React.Suspense
        fallback={<RadarStationDetails fallback />}
        name="RadarStationDetails"
      >
        <RadarStationDetails params={props.params} />
      </React.Suspense>
    </section>
  );
}
export type StationPage = typeof StationPage;

async function RadarStationDetails(props: {
  fallback?: boolean;
  params?: Promise<{ stationCode: string }>;
}) {
  if (props.fallback) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        Loading radar station…
      </p>
    );
  }

  const stationCode = props.params
    ? (await props.params).stationCode
    : undefined;

  if (!stationCode) return null;

  const catalog = await getUsRadarStations().catch((error: unknown) => {
    console.error("Radar station catalog failed:", error);
    return null;
  });
  if (catalog === null) {
    return (
      <>
        <p>Couldn’t load the radar station.</p>
      </>
    );
  }

  const station = catalog.find((entry) => entry.id === stationCode);
  if (!station) notFound();

  return (
    <>
      <h2 className="text-lg font-semibold">{station.name}</h2>
      <p className="text-muted-foreground text-sm">{station.id}</p>
      <section aria-labelledby="nexrad-files-title" className="mbs-6">
        <h3 className="font-semibold" id="nexrad-files-title">
          NEXRAD Level II files
        </h3>
        <p className="text-muted-foreground mbe-3 text-sm">
          Past 48 hours · UTC
        </p>
        <React.Suspense
          fallback={<StationNexradFiles fallback stationCode={station.id} />}
          name="StationNexradFiles"
        >
          <StationNexradFiles stationCode={station.id} />
        </React.Suspense>
      </section>
    </>
  );
}

async function StationNexradFiles(props: {
  fallback?: boolean;
  stationCode: string;
}) {
  if (props.fallback) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        Loading NEXRAD files…
      </p>
    );
  }

  await io();
  const recentFiles = await getRecentNexradFiles(
    props.stationCode,
    Date.now(),
  ).catch((error: unknown) => {
    console.error("NEXRAD file list failed:", error);
    return null;
  });
  if (recentFiles === null) return <p>Couldn’t load the NEXRAD files.</p>;

  const files = recentFiles.slice(0, 100);
  if (files.length === 0) return <p className="text-sm">0 files</p>;

  const lastUpdated = Temporal.Instant.fromEpochMilliseconds(
    files[0].timestamp,
  );

  return (
    <>
      <p className="mbe-2 text-sm">
        {files.length.toLocaleString("en-US")}{" "}
        {files.length === 1 ? "file" : "files"} · Last updated{" "}
        <time dateTime={lastUpdated.toString()}>
          {scanDateFormat.format(lastUpdated.epochMilliseconds)} UTC
        </time>
      </p>
      <ul
        className="bg-card divide-y divide-border overflow-hidden rounded-lg border border-border"
        role="list"
      >
        {files.map((file) => {
          const scanDate = new Date(file.timestamp);

          return (
            <li key={file.key}>
              <Link
                className="hover:bg-accent focus-visible:bg-accent flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm pointer-coarse:py-3"
                href={`/v2/stations/${props.stationCode}/radials/${file.key}`}
                prefetch={false}
              >
                <span className="wrap-anywhere">
                  {file.key.slice(file.key.lastIndexOf("/") + 1)}
                </span>
                <time
                  className="text-muted-foreground"
                  dateTime={scanDate.toISOString()}
                >
                  {scanDateFormat.format(scanDate)}
                </time>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
