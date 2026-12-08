"use client";

import React from "react";
import { gateDistanceLimitKm } from "#/app/(v2)/v2/gate-distance-limit";
import { radialSampleRate } from "#/app/(v2)/v2/radial-sample-rate";
import { reflectivityDomain } from "#/app/(v2)/v2/reflectivity-domain";

export type RadarScanStats = {
  p10: number | null;
  p50: number | null;
  p90: number | null;
  pointsRendered: number | null;
  renderDurationMs: number | null;
  timeDomain: [number, number] | null;
};

const eventName = "weather:radar-scan-stats";
const storagePrefix = `${eventName}:${reflectivityDomain.join("-")}:${radialSampleRate}:${gateDistanceLimitKm}:`;
const temporaryStats = new Map<string, string>();

export function saveRadarScanStats(fileKey: string, stats: RadarScanStats) {
  const key = `${storagePrefix}${fileKey}`;
  const value = JSON.stringify(stats);

  try {
    window.localStorage.setItem(key, value);
    temporaryStats.delete(key);
  } catch {
    temporaryStats.set(key, value);
  }

  window.dispatchEvent(new CustomEvent(eventName, { detail: key }));
}
export type saveRadarScanStats = typeof saveRadarScanStats;

export function useRadarScanStats(fileKey: string) {
  const key = `${storagePrefix}${fileKey}`;
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      function onStorage(event: StorageEvent) {
        if (event.key === null || event.key === key) onChange();
      }

      function onSave(event: Event) {
        if (event instanceof CustomEvent && event.detail === key) onChange();
      }

      window.addEventListener("storage", onStorage);
      window.addEventListener(eventName, onSave);

      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(eventName, onSave);
      };
    },
    [key],
  );
  const getSnapshot = React.useCallback(() => {
    const temporaryValue = temporaryStats.get(key);
    if (temporaryValue !== undefined) return temporaryValue;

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
  return snapshot === null ? null : parseRadarScanStats(snapshot);
}
export type useRadarScanStats = typeof useRadarScanStats;

function parseRadarScanStats(value: string): RadarScanStats | null {
  try {
    const {
      p10,
      p50,
      p90,
      pointsRendered,
      renderDurationMs,
      timeDomain,
    }: Partial<RadarScanStats> = JSON.parse(value);

    if (
      !isPercentile(p10) ||
      !isPercentile(p50) ||
      !isPercentile(p90) ||
      (timeDomain !== null &&
        (!Array.isArray(timeDomain) ||
          timeDomain.length !== 2 ||
          !isTimestamp(timeDomain[0]) ||
          !isTimestamp(timeDomain[1]) ||
          timeDomain[0] > timeDomain[1]))
    ) {
      return null;
    }

    return {
      p10,
      p50,
      p90,
      pointsRendered:
        typeof pointsRendered === "number" &&
        Number.isInteger(pointsRendered) &&
        pointsRendered >= 0
          ? pointsRendered
          : null,
      renderDurationMs:
        typeof renderDurationMs === "number" &&
        Number.isFinite(renderDurationMs) &&
        renderDurationMs >= 0
          ? renderDurationMs
          : null,
      timeDomain,
    };
  } catch {
    return null;
  }
}

function isPercentile(value: unknown): value is number | null {
  return (
    value === null || (typeof value === "number" && Number.isFinite(value))
  );
}

function isTimestamp(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isFinite(new Date(value).getTime())
  );
}
