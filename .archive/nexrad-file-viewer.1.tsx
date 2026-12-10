import * as d3 from "d3";
import React from "react";
import { ElevationChart } from "./elevation-chart";

export function NexradFile(props: { fileKey?: string; stationCode?: string }) {
  const fileKey = props.fileKey;

  return (
    <div className="space-y-3">
      <ElevationChart
        fileKey={fileKey}
        geography={
          <React.Suspense name="RadarGeography">
            {/* <RadarGeography stationCode={stationCode} /> */}
          </React.Suspense>
        }
        key={fileKey}
      />
    </div>
  );
}
export type NexradFile = typeof NexradFile;

// async function RadarGeography(props: { stationCode?: string }) {
//   if (!props.stationCode) return null;
//   const station = await fetchStationDetails(props.stationCode);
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
