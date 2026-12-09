"use client";

import { format } from "d3";
import Link from "next/link";
import { useRadarScanStats } from "./use-radar-scan-stats";

const scanDateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
});
const scanStartTimeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  timeZoneName: "short",
});
const reflectivityFormat = format("d");
const pointCountFormat = format(">4,d");
const renderTimeFormat = format(">6,.2f");

export function InterestingStations(props: {
  currentFileKey?: string;
  scans: readonly { fileKey: string; siteName: string }[];
}) {
  return (
    <section className="mbe-6">
      <h2 className="mbe-2 text-sm font-semibold" id="interesting-stations">
        Interesting stations
      </h2>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table
          aria-labelledby="interesting-stations"
          className="grid min-w-180 grid-cols-[minmax(12rem,1fr)_repeat(3,5.75rem)_repeat(3,4.5rem)] text-start text-sm"
          role="table"
        >
          <thead
            className="col-span-full grid grid-cols-subgrid"
            role="rowgroup"
          >
            <tr
              className="col-span-full grid grid-cols-subgrid items-center gap-x-3 bg-card px-3 py-2 text-xs text-muted-foreground"
              role="row"
            >
              <th role="columnheader" scope="col">
                Station
              </th>
              <th className="text-end" role="columnheader" scope="col">
                Points rendered
              </th>
              <th className="text-end" role="columnheader" scope="col">
                Time to render
              </th>
              <th className="text-end" role="columnheader" scope="col">
                Points per second
              </th>
              <th className="text-end" role="columnheader" scope="col">
                10th
              </th>
              <th className="text-end" role="columnheader" scope="col">
                Median
              </th>
              <th className="text-end" role="columnheader" scope="col">
                90th
              </th>
            </tr>
          </thead>
          {props.scans.map((scan) => (
            <StationRows
              fileKey={scan.fileKey}
              isCurrent={scan.fileKey === props.currentFileKey}
              key={scan.fileKey}
              siteName={scan.siteName}
            />
          ))}
        </table>
      </div>
    </section>
  );
}
export type InterestingStations = typeof InterestingStations;

function StationRows(props: {
  fileKey: string;
  isCurrent: boolean;
  siteName: string;
}) {
  const stats = useRadarScanStats(props.fileKey);
  const pointsRendered = stats?.pointsRendered;
  const renderDurationMs = stats?.renderDurationMs;
  const pointsPerSecond =
    pointsRendered != null && renderDurationMs != null && renderDurationMs > 0
      ? (pointsRendered * 1000) / renderDurationMs
      : null;

  return (
    <tbody
      className="col-span-full grid grid-cols-subgrid gap-y-1 border-bs border-border py-2 tabular-nums has-aria-[current=page]:bg-primary/10 has-aria-[current=page]:font-semibold has-aria-[current=page]:inset-ring-2 has-aria-[current=page]:inset-ring-primary/70"
      role="rowgroup"
    >
      <tr
        className="col-span-full grid grid-cols-subgrid items-baseline gap-x-3 px-3"
        role="row"
      >
        <th className="font-normal" role="rowheader" scope="rowgroup">
          <Link
            aria-current={props.isCurrent ? "page" : undefined}
            className="text-primary underline underline-offset-4 aria-[current=page]:font-bold"
            href={`/v2/radials/${props.fileKey}`}
          >
            {props.siteName}
          </Link>
        </th>
        <td className="text-end whitespace-pre" role="cell">
          {formatPointCount(pointsRendered)}
        </td>
        <td className="text-end whitespace-pre" role="cell">
          {formatRenderDuration(renderDurationMs)}
        </td>
        <td className="text-end whitespace-pre" role="cell">
          {formatPointCount(pointsPerSecond)}
        </td>
        <td className="text-end" role="cell">
          {formatReflectivity(stats?.p10)}
        </td>
        <td className="text-end" role="cell">
          {formatReflectivity(stats?.p50)}
        </td>
        <td className="text-end" role="cell">
          {formatReflectivity(stats?.p90)}
        </td>
      </tr>
      <tr
        className="col-span-full grid grid-cols-subgrid px-3 text-xs text-muted-foreground"
        role="row"
      >
        <td className="col-span-full whitespace-nowrap" colSpan={7} role="cell">
          {stats?.timeDomain ? formatScanTiming(stats.timeDomain) : "-"}
        </td>
      </tr>
    </tbody>
  );
}

function formatScanTiming([start, end]: [number, number]) {
  const durationSeconds = Math.round((end - start) / 1000);
  const minutes = Math.floor(durationSeconds / 60);
  const seconds = durationSeconds % 60;
  const duration = minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;

  return `${scanDateFormat.format(start)} · ${scanStartTimeFormat.format(start)} · ${duration}`;
}

function formatReflectivity(value: null | number | undefined) {
  return value == null ? "-" : reflectivityFormat(value);
}

function formatRenderDuration(durationMs: null | number | undefined) {
  return durationMs == null ? "-" : `${renderTimeFormat(durationMs / 1000)} s`;
}

function formatPointCount(value: null | number | undefined) {
  return value == null ? "-" : `${pointCountFormat(value / 1000)} k`;
}
