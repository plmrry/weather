import type Level2Radar from "nexrad-level-2-data";
import type { Header, MessageHeader } from "nexrad-level-2-data";
import * as d3 from "d3";
import NexradLevel2Data from "nexrad-level-2-data";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import React from "react";
import { fetchRadarStationDetails } from "#/app/(v2)/v2/stations/[stationCode]/fetch-station-details";
import { NexradViewerClient } from "#/app/(v2)/v2/stations/[stationCode]/radials/[...fileKey]/nexrad-viewer-client.tsx";
import { fetchNexradFile } from "#/app/(v2)/v2/stream/[...key]/fetch-nexrad-file";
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

  const radarHeader = getRadarData({ fileKey }).then(
    (radarData) => radarData.header,
  );

  return (
    <NexradViewerClient
      getElevationData={async () => {
        "use server";
        const radarData = await getRadarData({ fileKey });
        const generator = getElevationData({ radarData });
        return generator;
      }}
      getHighResData={async ({
        elevationNumber,
        radialNumber,
      }: {
        elevationNumber: number;
        radialNumber: number;
      }) => {
        "use server";
        const radarData = await getRadarData({ fileKey });
        const generator = getHighResData({
          elevationNumber,
          radarData,
          radialNumber,
        });
        return generator;
      }}

      getRadialHeaders={async ({
        elevationNumber,
      }: {
        elevationNumber: number;
      }) => {
        "use server";
        const radarData = await getRadarData({ fileKey });
        const generator = getRadialHeaders({
          elevationNumber,
          radarData,
        });
        return generator;
      }}
      radarHeader={radarHeader}
    />
  );
}
type NexradViewer = typeof NexradViewer;

let radarData: NexradLevel2Data | null = null;

async function getRadarData({
  fileKey,
}: {
  fileKey: string;
}): Promise<Level2Radar> {
  if (radarData) return radarData;
  const array = await fetchNexradFileCached({ fileKey });
  radarData = new NexradLevel2Data(array);
  return radarData;
}
type getRadarData = typeof getRadarData;

async function* getElevationData({
  radarData,
}: {
  radarData: NexradLevel2Data;
}) {
  const elevations = radarData.listElevations();
  for (const elevationNumber of elevations) {
    radarData.setElevation(elevationNumber);
    const numRadials = radarData.getScans();
    yield { elevationNumber, numRadials };
  }
  return;
}

async function* getHighResData({
  elevationNumber,
  radarData,
  radialNumber,
}: {
  elevationNumber: number;
  radarData: NexradLevel2Data;
  radialNumber: number;
}) {
  radarData.setElevation(elevationNumber);
  const header = radarData.getHeader(radialNumber);
  const highResData = radarData.getHighresReflectivity(radialNumber);
  console.log(`High-res data for radial ${radialNumber}:`, highResData);
  return yield {
    header,
    highResData,
  };
}

async function* getRadialHeaders({
  elevationNumber,
  radarData,
}: {
  elevationNumber: number;
  radarData: NexradLevel2Data;
}): AsyncGenerator<{ radialHeader: MessageHeader }> {
  radarData.setElevation(elevationNumber);
  const numRadials = radarData.getScans();
  for (const radialNumber of d3.range(numRadials)) {
    const radialHeader = radarData.getHeader(radialNumber);
    yield { radialHeader };
  }
  return;
}

const fetchNexradFileCached = React.cache(async function fetchNexradFileCached({
  fileKey,
}: {
  fileKey: string;
}): Promise<Uint8Array> {
  "use cache: remote";
  cacheLife("seconds");

  const response = await fetchNexradFile({
    fileKey: fileKey ?? "",
  });

  const arrayBuffer = await response.arrayBuffer();

  const typedArray = new Uint8Array(arrayBuffer);

  return typedArray;
});
type fetchNexradFileCached = typeof fetchNexradFileCached;

export async function RadarStationDetails(props: {
  children?: React.ReactNode;
  fallback?: boolean;
  fallbackSiteName?: string;
  params?: Promise<{ fileKey?: string[]; stationCode?: string }>;
  stationCode?: string;
}) {
  const params = await props.params;

  const stationCode = params?.stationCode ?? "-";

  const stationDetails = stationCode
    ? await fetchRadarStationDetails({ stationCode })
    : null;

  if (!props.fallback && !stationDetails) {
    notFound();
  }

  const stationName = stationDetails?.name ?? "—";

  const { latitude: stationLatitude, longitude: stationLongitude } =
    stationDetails?.coordinates ?? {};

  return (
    <dl
      aria-label="Radar station details"
      className="bg-card grid grid-cols-3 gap-x-4 gap-y-2 rounded-lg border border-border px-4 py-3 text-sm [text-wrap-mode:nowrap]"
    >
      <div>
        <dt className="text-muted-foreground text-xs">Station code</dt>
        <dd className="font-mono">{stationCode}</dd>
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
