import React from "react";
// import { ElevationChart } from "./[...key]/elevation-chart";
// import { getRadarGeography } from "./[...key]/get-radar-geography";
// import { getRadarStation } from "./[...key]/get-radar-station";
// import { RadarRenderStats } from "./[...key]/radar-render-stats";
// import { RadarStationDetails } from "./[...key]/radar-station-details";

export function NexradFileShell(props: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <h2>Nexrad File</h2>
      <React.Suspense name="NexradFile">{props.children}</React.Suspense>
    </div>
  );
}
export type NexradFileShell = typeof NexradFileShell;

function getStationCode(fileKey: string) {
  return fileKey.split("/")[3]?.toUpperCase() ?? "";
}

export function NexradFile(props: { fileKey: string }) {
  const stationCode = getStationCode(props.fileKey);
  // const fallbackSiteName = recentScans.find(
  //   (scan) => getStationCode(scan.fileKey) === stationCode,
  // )?.siteName;

  return (
    <div className="space-y-3">
      {/* <React.Suspense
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
        <RadarRenderStats fileKey={props.fileKey} />
      </React.Suspense>
      <div className="font-mono text-xs wrap-anywhere text-muted-foreground">
        {props.fileKey}
      </div>
      <ElevationChart
        fileKey={props.fileKey}
        geography={
          <React.Suspense name="RadarGeography">
            <RadarGeography stationCode={stationCode} />
          </React.Suspense>
        }
        key={props.fileKey}
      /> */}
    </div>
  );
}
export type NexradFile = typeof NexradFile;

// async function RadarGeography(props: { stationCode: string }) {
//   const station = await getRadarStation(props.stationCode);
//   if (!station?.coordinates) return null;

//   const [latitude, longitude] = station.coordinates;
//   const { roadsPath, statesPath } = await getRadarGeography({
//     latitude,
//     longitude,
//   });

//   return (
//     <g className="stroke-current text-foreground" fill="none">
//       {roadsPath && (
//         <path
//           d={roadsPath}
//           data-map-layer="roads"
//           strokeOpacity={0.35}
//           strokeWidth={0.75}
//           vectorEffect="non-scaling-stroke"
//         />
//       )}
//       {statesPath && (
//         <path
//           d={statesPath}
//           data-map-layer="states"
//           strokeOpacity={0.65}
//           strokeWidth={1.25}
//           vectorEffect="non-scaling-stroke"
//         />
//       )}
//     </g>
//   );
// }
