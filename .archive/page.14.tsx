import type Level2Radar from "nexrad-level-2-data";
import * as d3 from "d3";
import NexradLevel2Data from "nexrad-level-2-data";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import React from "react";
import { array } from "zod/v4/mini";
import { NexradViewerClient } from "#/app/(v2)/v2/stations/[stationCode]/radials/[...fileKey]/nexrad-viewer-client.tsx";
import { fetchNexradFile } from "#/app/(v2)/v2/stream/[...key]/fetch-nexrad-file";
import { NexradFile } from "./nexrad-file-viewer";
import { RadarRenderStats } from "./radar-render-stats";
import { TestLoader } from "./test-loader";

export default async function StationRadialsPage(
  props: PageProps<"/v2/stations/[stationCode]/radials/[...fileKey]">,
) {
  return (
    <div className="w-full max-w-3xl">
      <h2>Nexrad File Hello</h2>
      <React.Suspense
        fallback={<RadarStationDetails />}
        name="RadarStationDetails"
      >
        <RadarStationDetails params={props.params}>
          <RadarRenderStats params={props.params} />
        </RadarStationDetails>
      </React.Suspense>
      <React.Suspense name="StationNexradFile">
        {/* <StationNexradFile params={props.params} /> */}
      </React.Suspense>
      <React.Suspense fallback={<div>Loading Test...</div>} name="Test">
        <NexradTest params={props.params} />
      </React.Suspense>
    </div>
  );
}
export type StationRadialsPage = typeof StationRadialsPage;

async function NexradTest(props: {
  params?: Promise<{ fileKey?: string[]; stationCode?: string }>;
}) {
  const params = await props.params;
  const fileKey = params?.fileKey?.join("/");

  if (!fileKey) {
    notFound();
  }

  // const testResponse = fetchNexradFile({
  //   fileKey: fileKey ?? "",
  // }).then((res) => res.arrayBuffer())
  //   .then((arrayBuffer) => new NexradLevel2Data(new Uint8Array(arrayBuffer)))
  //   .then((radarData) => {
  //     const header = radarData.getHeader();
  //     console.log(header.length);
  //     return header;
  //   })

  return (
    <div>
      <div>NexradTest</div>
      <NexradViewerClient
        getDoubleGenerator={async (
          id?: number,
        ): Promise<AsyncGenerator<any, void, unknown>> => {
          "use server";

          const generator = double();

          console.log("double generator", id, generator);

          return generator;
        }}
        getRadialGenerator={async (): Promise<
          AsyncGenerator<any, void, unknown>
        > => {
          "use server";

          const generator = getRadialGenerator({
            elevation: 0,
            radarData: await fetchRadarData({ fileKey }),
            radialIndex: 0,
          });

          console.log("radial fetcher gen", generator);

          return generator;
        }}
        listScans={async (): Promise<AsyncGenerator<any, void, unknown>> => {
          "use server";

          const generator = fetchScans({ fileKey });

          console.log("gen", generator);

          return generator;
        }}
      />
    </div>
  );
}
type NexradTest = typeof NexradTest;

async function* double(id?: number) {
  yield `Starting double generator with id: ${id}`;
  let done = false;
  let next = Math.floor(Math.random() * 1000000);
  setTimeout(() => {
    done = true;
  }, 5_000);
  while (!done) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    next = Math.floor(Math.random() * 1000000);
    yield next;
  }
  yield "DONEZO";
}

async function* getRadialGenerator({
  elevation,
  radarData,
  radialIndex,
}: {
  elevation: number;
  radarData: NexradLevel2Data;
  radialIndex: number;
}) {
  radarData.setElevation(elevation);
  const header = radarData.getHeader(radialIndex);
  const highResData = radarData.getHighresReflectivity(radialIndex);

  yield {
    elevation,
    header,
    highResData,
    radialIndex,
  };
}

const fetchScans = async function* fetchScans({
  fileKey,
}: {
  fileKey: string;
}) {
  const radarData: NexradLevel2Data = await fetchRadarData({
    fileKey: fileKey ?? "",
  });

  const elevations = radarData.listElevations();

  for (const elevation of elevations) {
    radarData.setElevation(elevation);
    const radialCount = radarData.getScans();

    for (const radialIndex of d3.range(radialCount)) {
      const radialHeader = radarData.getHeader(radialIndex);
      yield {
        elevation,
        radialHeader,
        scan: `elevation: ${elevation} / ${elevations.length} Radial: ${radialIndex + 1} / ${radialCount}`,
      };
    }
  }
};
type fetchScans = typeof fetchScans;

async function fetchRadarData({
  fileKey,
}: {
  fileKey: string;
}): Promise<Level2Radar> {
  const array = await fetchNexradFileCached({ fileKey });
  const radarData: Level2Radar = new NexradLevel2Data(array);
  return radarData;
}
type fetchRadarData = typeof fetchRadarData;

const fetchNexradFileCached = React.cache(async function fetchNexradFileCached({
  fileKey,
}: {
  fileKey: string;
}): Promise<Uint8Array> {
  "use cache";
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
    ? await fetchStationDetails(stationCode)
    : null;

  const stationName = stationDetails?.name ?? "—";

  const stationCoordinates = stationDetails?.coordinates ?? [0, 0];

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

const fetchStationDetails = React.cache(async function fetchRadarStation(
  stationCode: string,
) {
  "use cache";
  cacheLife("weeks");
  cacheTag("station-details");

  const url = new URL(
    "/access/homr/services/station/search",
    "https://www.ncei.noaa.gov",
  );

  url.search = new URLSearchParams({
    definitions: "false",
    phrData: "false",
    platform: "NEXRAD",
    qid: `ICAO:${stationCode}`,
  }).toString();

  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });

  const data = (await response.json()) as {
    stationCollection?: {
      stations?: {
        header?: {
          latitude_dec?: string;
          longitude_dec?: string;
          preferredName?: string;
        };
        location?: { elevations?: { elevationFeet?: string }[] };
      }[];
    };
  };

  const stations = data.stationCollection?.stations;

  if ((stations?.length ?? 0) < 1) return null;

  const station = stations?.[0];

  if (!station) return null;

  const latitude = Number(station.header?.latitude_dec?.trim() || undefined);

  const longitude = Number(station.header?.longitude_dec?.trim() || undefined);

  const name = station.header?.preferredName?.toLocaleLowerCase();

  return {
    coordinates: [longitude, latitude],
    name: name || null,
  };
});
