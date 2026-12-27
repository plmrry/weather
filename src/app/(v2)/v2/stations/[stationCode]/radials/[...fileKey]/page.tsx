import React from "react";
import * as d3 from "d3";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRun } from "workflow/api";
import { fetchRadarStationDetails } from "#/app/(v2)/v2/stations/[stationCode]/fetch-station-details";
import { NexradViewerClient } from "#/app/(v2)/v2/stations/[stationCode]/radials/[...fileKey]/nexrad-viewer-client.tsx";
import { readProcessedScan } from "#/nexrad/processed-scan";
import { RadarRenderStats } from "./radar-render-stats";

export default async function StationRadialsPage(
  props: PageProps<"/v2/stations/[stationCode]/radials/[...fileKey]">,
) {
  return (
    <div className="w-full max-w-3xl">
      <React.Suspense
        fallback={<RadarStationDetails />}
        name="RadarStationDetails"
      >
        <RadarStationDetails params={props.params}>
          <RadarRenderStats params={props.params} />
        </RadarStationDetails>
      </React.Suspense>
      <React.Suspense fallback={<div>Loading Test...</div>} name="NexradViewer">
        <NexradViewer params={props.params} />
      </React.Suspense>
    </div>
  );
}
export type StationRadialsPage = typeof StationRadialsPage;

async function NexradViewer(props: {
  params?: Promise<{ fileKey?: string[]; stationCode?: string }>;
}) {
  const params = await props.params;
  const fileKey = params?.fileKey?.join("/");

  if (!fileKey) {
    notFound();
  }

  await io();
  const latest = await readProcessedScan().catch((error: unknown) => {
    console.error("Reading the processed scan failed:", error);
    return null;
  });

  // Visits never start a run. The daily schedule in `vercel.ts` does.
  if (latest?.fileKey !== fileKey) {
    return (
      <p className="py-4 text-sm">
        This scan hasn’t been processed. One scan is processed each day.{" "}
        {latest && (
          <Link
            className="underline underline-offset-4"
            href={`/v2/stations/${latest.stationCode}/radials/${latest.fileKey}`}
            prefetch={false}
          >
            See the latest one
          </Link>
        )}
      </p>
    );
  }

  const { runId } = latest;

  return (
    <NexradViewerClient
      getWorkflowStreams={async () => {
        "use server";
        const run = getRun(runId);
        return [
          {
            namespace: "logs",
            readable: run.getReadable({ namespace: "logs" }),
          },
          {
            namespace: "radar",
            readable: run.getReadable({ namespace: "radar" }),
          },
          {
            namespace: "radar:elevation",
            readable: run.getReadable({ namespace: "radar:elevation" }),
          },
          {
            namespace: "radar:elevation:radial",
            readable: run.getReadable({ namespace: "radar:elevation:radial" }),
          },
        ];
      }}
    />
  );
}
type NexradViewer = typeof NexradViewer;

export async function RadarStationDetails(props: {
  children?: React.ReactNode;
  fallback?: boolean;
  fallbackSiteName?: string;
  params?: Promise<{ fileKey?: string[]; stationCode?: string }>;
  stationCode?: string;
}) {
  const params = await props.params;

  // Without a station this is the loading state, which has nothing to fetch.
  const stationCode = params?.stationCode ?? props.stationCode;

  const stationDetails = stationCode
    ? await fetchRadarStationDetails({ stationCode })
    : null;

  if (!props.fallback && stationCode && !stationDetails) {
    notFound();
  }

  const stationName = stationDetails?.name ?? "—";

  const { latitude: stationLatitude, longitude: stationLongitude } =
    stationDetails?.coordinates ?? {};

  return (
    <dl
      aria-label="Radar station details"
      className="bg-card grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border px-4 py-3 text-sm sm:grid-cols-3 sm:text-nowrap"
    >
      <div>
        <dt className="text-muted-foreground text-xs">Station code</dt>
        <dd className="font-mono">{stationCode ?? "-"}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-xs">Site name</dt>
        <dd>{stationName}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-xs">Coordinates</dt>
        <dd className="tabular-nums">
          {stationLatitude !== undefined && stationLongitude !== undefined
            ? formatCoordinates({
                latitude: stationLatitude,
                longitude: stationLongitude,
              })
            : "—"}
        </dd>
      </div>
      {props.children}
    </dl>
  );
}
export type RadarStationDetails = typeof RadarStationDetails;

function formatCoordinates({
  latitude = NaN,
  longitude = NaN,
}: {
  latitude?: number;
  longitude?: number;
}) {
  const specifier = ".1f";
  const formatNorth = d3.format(specifier, { suffix: "° N" });
  const formatSouth = d3.format(specifier, { suffix: "° S" });
  const formatEast = d3.format(specifier, { suffix: "° E" });
  const formatWest = d3.format(specifier, { suffix: "° W" });
  const latitudeFormatted =
    latitude > 0
      ? formatNorth(Math.abs(latitude))
      : formatSouth(Math.abs(latitude));
  const longitudeFormatted =
    longitude < 0
      ? formatWest(Math.abs(longitude))
      : formatEast(Math.abs(longitude));
  return [latitudeFormatted, longitudeFormatted].join(", ");
}
