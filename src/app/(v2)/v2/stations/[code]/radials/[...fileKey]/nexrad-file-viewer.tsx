import * as d3 from "d3";
import React from "react";
import { ElevationChart } from ".//elevation-chart";
import { getRadarGeography } from "./get-radar-geography";
import { getRadarStation } from "./get-radar-station";
import { RadarRenderStats } from "./radar-render-stats";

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

  return (
    <div className="space-y-3">
      <React.Suspense name="RadarStationDetails">
        <RadarStationDetails
          fallbackSiteName={"Fallback Site"}
          stationCode={stationCode}
        >
          <RadarRenderStats fileKey={props.fileKey} />
        </RadarStationDetails>
      </React.Suspense>
      <ElevationChart
        fileKey={props.fileKey}
        geography={
          <React.Suspense name="RadarGeography">
            <RadarGeography stationCode={stationCode} />
          </React.Suspense>
        }
        key={props.fileKey}
      />
    </div>
  );
}
export type NexradFile = typeof NexradFile;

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

export async function RadarStationDetails(props: {
  children?: React.ReactNode;
  fallback?: boolean;
  fallbackSiteName?: string;
  stationCode: string;
}) {
  const station = props.fallback
    ? null
    : await getRadarStation(props.stationCode);

  return (
    <dl
      aria-label="Radar station details"
      className="grid grid-cols-3 gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 text-sm"
    >
      <div>
        <dt className="text-xs text-muted-foreground">Station code</dt>
        <dd className="font-mono">{props.stationCode || "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Site name</dt>
        <dd>{station?.name ?? props.fallbackSiteName ?? "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Coordinates</dt>
        <dd className="tabular-nums">
          {station?.coordinates
            ? formatCoordinates(...station.coordinates)
            : "—"}
        </dd>
      </div>
      {props.children}
    </dl>
  );
}
export type RadarStationDetails = typeof RadarStationDetails;

function formatCoordinates(latitude: number, longitude: number) {
  const specifier = ".2f";
  const formatNorth = d3.format(specifier, { suffix: "° N" });
  const formatSouth = d3.format(specifier, { suffix: "° S" });
  const formatEast = d3.format(specifier, { suffix: "° E" });
  const formatWest = d3.format(specifier, { suffix: "° W" });
  const latitudeFormatted =
    latitude < 0
      ? formatSouth(Math.abs(latitude))
      : formatNorth(Math.abs(latitude));
  const longitudeFormatted =
    longitude < 0
      ? formatWest(Math.abs(longitude))
      : formatEast(Math.abs(longitude));
  return [latitudeFormatted, longitudeFormatted].join(", ");
}
