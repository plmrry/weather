import React from "react";
import { fetchNexradRadialsStream } from "#/app/(v2)/v2/fetch-nexrad-radials-stream";
import { ElevationChart } from "./elevation-chart";
import { getRadarGeography } from "./get-radar-geography";
import { getRadarStation } from "./get-radar-station";
import { InterestingStations } from "./interesting-stations";
import { RadarStationDetails } from "./radar-station-details";

const recentScans = [
  {
    fileKey: "2026/12/08/KATX/KATX20261208_152233_V06",
    siteName: "Seattle, WA",
  },
  {
    fileKey: "2026/12/07/PAIH/PAIH20261207_203245_V06",
    siteName: "Cordova, AK",
  },
  {
    fileKey: "2026/12/08/KTYX/KTYX20261208_041336_V06",
    siteName: "Tug Hill, NY",
  },
  {
    fileKey: "2026/12/07/KJAX/KJAX20261207_234834_V06",
    siteName: "Jacksonville, FL",
  },
  {
    fileKey: "2026/12/07/PHKM/PHKM20261207_221347_V06",
    siteName: "Hilo, HI",
  },
  {
    fileKey: "2026/12/08/KRTX/KRTX20261208_110042_V06",
    siteName: "Portland, OR",
  },
  {
    fileKey: "2026/12/08/PAHG/PAHG20261208_082747_V06",
    siteName: "Anchorage, AK",
  },
  {
    fileKey: "2026/12/07/KGYX/KGYX20261207_160206_V06",
    siteName: "Central Maine",
  },
  {
    fileKey: "2026/12/07/KMQT/KMQT20261207_182912_V06",
    siteName: "Upper Peninsula, MI",
  },
  {
    fileKey: "2026/12/08/TJUA/TJUA20261208_045820_V06",
    siteName: "Puerto Rico",
  },
];

export default async function NexradRadialsPage(
  props: PageProps<"/v2/radials/[...key]">,
) {
  return (
    <div className="w-[calc(100dvw-2rem)] max-w-5xl">
      <React.Suspense
        fallback={<InterestingStations scans={recentScans} />}
        name="InterestingStations"
      >
        <RecentRadarScans params={props.params} />
      </React.Suspense>
      <div className="mx-auto max-w-3xl">
        <h2>Nexrad File</h2>
        <React.Suspense name="NexradFile">
          <NexradFile params={props.params} />
        </React.Suspense>
      </div>
    </div>
  );
}
export type NexradRadialsPage = typeof NexradRadialsPage;

function getStationCode(fileKey: string) {
  return fileKey.split("/")[3]?.toUpperCase() ?? "";
}

async function RecentRadarScans(props: { params: Promise<{ key: string[] }> }) {
  const [{ key }, scans] = await Promise.all([
    props.params,
    Promise.all(
      recentScans.map(async (scan) => {
        const station = await getRadarStation(getStationCode(scan.fileKey));
        return { ...scan, siteName: station?.name ?? scan.siteName };
      }),
    ),
  ]);

  return <InterestingStations currentFileKey={key.join("/")} scans={scans} />;
}

async function NexradFile(props: { params: Promise<{ key: string[] }> }) {
  const { key } = await props.params;

  const fileKey = key.join("/");
  const stationCode = getStationCode(fileKey);
  const fallbackSiteName = recentScans.find(
    (scan) => getStationCode(scan.fileKey) === stationCode,
  )?.siteName;

  return (
    <div className="space-y-3">
      <React.Suspense
        fallback={
          <RadarStationDetails
            fallback
            fallbackSiteName={fallbackSiteName}
            stationCode={stationCode}
          />
        }
        name="RadarStationDetails"
      >
        <RadarStationDetails
          fallbackSiteName={fallbackSiteName}
          stationCode={stationCode}
        />
      </React.Suspense>
      <div className="font-mono text-xs wrap-anywhere text-muted-foreground">
        {fileKey}
      </div>
      <ElevationChart
        fileKey={fileKey}
        geography={
          <React.Suspense fallback={null} name="RadarGeography">
            <RadarGeography stationCode={stationCode} />
          </React.Suspense>
        }
        key={fileKey}
      />
    </div>
  );
}

async function RadarGeography(props: { stationCode: string }) {
  const station = await getRadarStation(props.stationCode);
  if (!station?.coordinates) return null;

  const [latitude, longitude] = station.coordinates;
  const { roadsPath, statesPath } = await getRadarGeography({
    latitude,
    longitude,
  });

  return (
    <g className="stroke-current text-foreground" fill="none">
      {roadsPath && (
        <path
          d={roadsPath}
          data-map-layer="roads"
          strokeOpacity={0.35}
          strokeWidth={0.75}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {statesPath && (
        <path
          d={statesPath}
          data-map-layer="states"
          strokeOpacity={0.65}
          strokeWidth={1.25}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
}
