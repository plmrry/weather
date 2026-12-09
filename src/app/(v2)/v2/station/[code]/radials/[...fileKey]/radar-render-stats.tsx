"use client";

import { format } from "d3";
import { useRadarScanStats } from "./use-radar-scan-stats";

const pointCountFormat = format(",d");
const reflectivityFormat = format("d");
const renderTimeFormat = format(",.2f");

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  hourCycle: "h12",
  timeStyle: "short",
  timeZone: "UTC",
});

const nycDateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  hourCycle: "h12",
  timeStyle: "short",
  timeZone: "America/New_York",
});

const relativeTimeFormatter = new Intl.RelativeTimeFormat("en-US", {
  numeric: "auto",
});

export function RadarRenderStats(props: { fileKey: string }) {
  const stats = useRadarScanStats(props.fileKey);
  const scanStart = stats?.timeDomain?.[0];
  const pointsRendered = stats?.pointsRendered;
  const renderDurationMs = stats?.renderDurationMs;
  const pointsPerSecond =
    pointsRendered != null && renderDurationMs != null && renderDurationMs > 0
      ? (pointsRendered * 1000) / renderDurationMs
      : null;

  const metrics = [
    { label: "Points rendered", value: formatPointCount(pointsRendered) },
    { label: "Time to render", value: formatRenderDuration(renderDurationMs) },
    { label: "Points per second", value: formatPointCount(pointsPerSecond) },
    { label: "10th", value: formatReflectivity(stats?.p10) },
    { label: "Median", value: formatReflectivity(stats?.p50) },
    { label: "90th", value: formatReflectivity(stats?.p90) },
  ];

  return (
    <dl
      aria-label="Radar render statistics"
      className="grid grid-cols-3 gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 text-sm"
    >
      <div>
        <dt className="text-xs text-muted-foreground">Start date</dt>
        <dd className="tabular-nums">
          {scanStart === undefined ? (
            "—"
          ) : (
            <time dateTime={new Date(scanStart).toISOString()}>
              {dateTimeFormatter.format(scanStart)}
            </time>
          )}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Start date (NYC)</dt>
        <dd className="tabular-nums">
          {scanStart === undefined ? (
            "—"
          ) : (
            <time dateTime={new Date(scanStart).toISOString()}>
              {nycDateTimeFormatter.format(scanStart)}
            </time>
          )}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Start date</dt>
        <dd className="tabular-nums">
          {scanStart === undefined ? (
            "—"
          ) : (
            <time dateTime={new Date(scanStart).toISOString()}>
              {relativeTimeFormatter.format(
                Math.floor((scanStart - Date.now()) / 1000),
                "second",
              )}
            </time>
          )}
        </dd>
      </div>

      {metrics.map((metric) => (
        <div key={metric.label}>
          <dt className="text-xs text-muted-foreground">{metric.label}</dt>
          <dd className="tabular-nums">{metric.value}</dd>
        </div>
      ))}
    </dl>
  );
}
export type RadarRenderStats = typeof RadarRenderStats;

function formatPointCount(value: null | number | undefined) {
  return value == null ? "—" : `${pointCountFormat(value / 1000)} k`;
}

function formatRenderDuration(durationMs: null | number | undefined) {
  return durationMs == null ? "—" : `${renderTimeFormat(durationMs / 1000)} s`;
}

function formatReflectivity(value: null | number | undefined) {
  return value == null ? "—" : `${reflectivityFormat(value)} dBZ`;
}
