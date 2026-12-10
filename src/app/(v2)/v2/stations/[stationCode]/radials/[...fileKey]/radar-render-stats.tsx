"use client";

import * as d3 from "d3";
import defaultLocale from "d3-format/locale/en-US";
import React from "react";
import { Temporal } from "temporal-polyfill";

const customFormat = d3.formatLocale({
  ...(defaultLocale as any),
  nan: "—",
});

const durationFormatter = new Intl.DurationFormat("en", {
  milliseconds: "narrow",
  seconds: "narrow",
  secondsDisplay: "always",
});

const formatPoints = customFormat.format(",.0s", { suffix: " points" });
const formatReflectivity = customFormat.format("d", { suffix: " dBZ" });

const nycDateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  hourCycle: "h12",
  timeStyle: "short",
  timeZone: "America/New_York",
});

const relativeTimeFormatter = new Intl.RelativeTimeFormat("en-US", {
  numeric: "auto",
  style: "long",
});

export function RadarRenderStats(props: {
  params: Promise<{ fileKey?: string[] }>;
}) {
  const params = props.params ? React.use(props.params) : {};
  const fileKey = params?.fileKey?.join("/");
  const stats = useRadarScanStats({ fileKey });
  const pointsRendered = stats?.pointsRendered;
  const renderDurationMs = stats?.renderDurationMs;
  const scanStart = stats?.scanStart;

  console.debug("[RadarRenderStats]", { stats });

  const renderDurationSeconds =
    renderDurationMs != null ? renderDurationMs / 1000 : NaN;

  const pointsPerSecond =
    pointsRendered != null && renderDurationSeconds > 0
      ? pointsRendered / renderDurationSeconds
      : NaN;

  React.useEffect(() => {
    const perfObserver = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      console.debug("[RadarRenderStats] Performance entries:", entries);
    });
    perfObserver.observe({
      buffered: true,
      type: "mark",
    });
    return () => {
      perfObserver.disconnect();
    };
  }, []);

  const metrics = [
    { label: "Points rendered", value: formatPoints(pointsRendered ?? NaN) },
    {
      label: "Time to render",
      value: renderDurationMs
        ? durationFormatter.format({ milliseconds: 13245 })
        : "—",
    },
    { label: "Points per second", value: formatPoints(pointsPerSecond) },
    { label: "10th", value: formatReflectivity(stats?.p10 ?? NaN) },
    { label: "Median", value: formatReflectivity(stats?.p50 ?? NaN) },
    { label: "90th", value: formatReflectivity(stats?.p90 ?? NaN) },
  ];

  return (
    <>
      <div>
        <dt className="text-muted-foreground text-xs">Render start (NYC)</dt>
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
      <div className="col-start-2 -col-end-1">
        <dt className="text-muted-foreground text-xs">
          Render start (relative)
        </dt>
        <dd className="tabular-nums">
          {scanStart === undefined ? (
            "—"
          ) : (
            <time dateTime={new Date(scanStart).toISOString()}>
              {relativeTimeFormatter.format(
                Temporal.Now.instant().until(
                  Temporal.Instant.fromEpochMilliseconds(scanStart),
                  { smallestUnit: "minute" },
                ).minutes,
                "minutes",
              )}
            </time>
          )}
        </dd>
      </div>

      {metrics.map((metric) => (
        <div key={metric.label}>
          <dt className="text-muted-foreground text-xs">{metric.label}</dt>
          <dd className="tabular-nums">{metric.value}</dd>
        </div>
      ))}
    </>
  );
}
export type RadarRenderStats = typeof RadarRenderStats;

export type RadarScanStats = {
  p10?: number;
  p50?: number;
  p90?: number;
  pointsRendered?: number;
  renderDurationMs?: number;
  scanStart?: number;
};

const storagePrefix = "weather:radar-scan-stats";

export function useRadarScanStats(props: { fileKey?: string }) {
  const fileKey = props.fileKey ?? "";
  const key = `${storagePrefix}:${fileKey}`;
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      function onStorage(event: StorageEvent) {
        if (event.key === null || event.key === key) onChange();
      }

      function onSave(event: Event) {
        if (event instanceof CustomEvent && event.detail === key) onChange();
      }

      window.addEventListener("storage", onStorage);
      window.addEventListener("weather:radar-scan-stats", onSave);

      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("weather:radar-scan-stats", onSave);
      };
    },
    [key],
  );
  const getSnapshot = React.useCallback(() => {
    console.log("snapshot", key);

    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }, [key]);

  const snapshot = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => null,
  );
  return snapshot === null ? null : JSON.parse(snapshot);
}
export type useRadarScanStats = typeof useRadarScanStats;

export function saveRadarScanStats(fileKey: string, stats: RadarScanStats) {
  const key = `${storagePrefix}:${fileKey}`;
  const value = JSON.stringify(stats);

  try {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new CustomEvent(storagePrefix, { detail: key }));
  } catch {}
}
export type saveRadarScanStats = typeof saveRadarScanStats;
