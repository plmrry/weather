import * as d3 from "d3";
import { cacheLife } from "next/cache";
import React from "react";
import { NexradFile } from "./nexrad-file-viewer";
import { RadarRenderStats } from "./radar-render-stats";

export default function StationRadialsPage(
  props: PageProps<"/v2/stations/[stationCode]/radials/[...fileKey]">,
) {
  return (
    <div className="w-full max-w-3xl">
      <h2>Nexrad File</h2>
      <React.Suspense
        fallback={<RadarStationDetails />}
        name="RadarStationDetails"
      >
        <RadarStationDetails params={props.params}>
          <RadarRenderStats params={props.params} />
        </RadarStationDetails>
      </React.Suspense>
      <React.Suspense fallback={<NexradFileShell />} name="StationNexradFile">
        <StationNexradFile params={props.params} />
      </React.Suspense>
    </div>
  );
}
export type StationRadialsPage = typeof StationRadialsPage;

async function StationNexradFile(props: {
  params?: Promise<{ fileKey?: string[]; stationCode?: string }>;
}) {
  return (
    <NexradFileShell>
      <NexradFile
        fileKey={
          props?.params ? (await props.params)?.fileKey?.join("/") : undefined
        }
        stationCode={
          props?.params ? (await props.params)?.stationCode : undefined
        }
      />
    </NexradFileShell>
  );
}

export function NexradFileShell(props: {
  children?: React.ReactNode;
  fileKey?: string;
  stationCode?: string;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <React.Suspense name="NexradFile">{props.children}</React.Suspense>
    </div>
  );
}
export type NexradFileShell = typeof NexradFileShell;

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
    ? await fetchStationDetails(stationCode)
    : null;

  const stationName = stationDetails?.name ?? "—";

  const stationCoordinates = stationDetails?.coordinates ?? [0, 0];

  return (
    <dl
      aria-label="Radar station details"
      className="grid grid-cols-3 gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 text-sm [text-wrap-mode:nowrap]"
    >
      <div>
        <dt className="text-xs text-muted-foreground">Station code</dt>
        <dd className="font-mono">{stationCode}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Site name</dt>
        <dd>{stationName}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Coordinates</dt>
        <dd className="tabular-nums">
          {stationCoordinates
            ? formatCoordinates({
                latitude: stationCoordinates[0],
                longitude: stationCoordinates[1],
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

type HomeStation = {
  header?: {
    latitude_dec?: string;
    longitude_dec?: string;
    preferredName?: string;
  };
  location?: { elevations?: { elevationFeet?: string }[] };
};

const fetchStationDetails = React.cache(async function fetchRadarStation(
  stationCode: string,
) {
  "use cache";
  cacheLife("weeks");

  const url = new URL(
    "https://www.ncei.noaa.gov/access/homr/services/station/search",
  );
  url.search = new URLSearchParams({
    definitions: "false",
    phrData: "false",
    platform: "NEXRAD",
    qid: `ICAO:${stationCode}`,
  }).toString();

  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });

  if (!response.ok) {
    throw new Error(`Radar station lookup failed: ${response.status}`);
  }

  const data: { stationCollection?: { stations?: HomeStation[] } } =
    await response.json();

  const stations = data.stationCollection?.stations;

  if (stations?.length !== 1) return null;

  const [station] = stations;

  const latitude = Number(station.header?.latitude_dec?.trim() || undefined);

  const longitude = Number(station.header?.longitude_dec?.trim() || undefined);

  const elevation = Number(
    station.location?.elevations?.[0]?.elevationFeet?.trim() || undefined,
  );

  const name = station.header?.preferredName
    ?.trim()
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/, [A-Za-z]{2}$/, (region) => region.toUpperCase());

  return {
    coordinates:
      Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
        ? ([latitude, longitude] as const)
        : null,
    elevation:
      Number.isFinite(elevation) && elevation !== -99999 ? elevation : null,
    name: name || null,
  };
});
