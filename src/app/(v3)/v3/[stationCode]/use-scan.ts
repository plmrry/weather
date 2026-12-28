"use client";
import React from "react";
import type { Scan } from "#/nexrad/archive";
import { listScans } from "#/nexrad/archive";
import { loadScan } from "#/nexrad/load-scan";
import { Volume } from "#/nexrad/volume";

export const loopLength = 12;
const refreshMilliseconds = 60_000;

export type ScanState = {
  error: null | string;
  /** Time from asking for the scan to having its first radials to draw. */
  firstRadialsMs: null | number;
  receivedBytes: number;
  /** Goes up whenever the volume gains radials. */
  revision: number;
  status: "done" | "failed" | "loading";
  totalBytes: number;
  totalMs: null | number;
  volume: Volume;
};

function createScanState(): ScanState {
  return {
    error: null,
    firstRadialsMs: null,
    receivedBytes: 0,
    revision: 0,
    status: "loading",
    totalBytes: 0,
    totalMs: null,
    volume: new Volume(),
  };
}

/** Loads one scan and re-renders, at most once a frame, as it fills in. */
export function useScan(key: null | string): ScanState {
  const [state, setState] = React.useState<{ key: null | string } & ScanState>(
    () => ({ key, ...createScanState() }),
  );

  React.useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const startedAt = performance.now();
    let current: ScanState = createScanState();
    let frame = 0;

    const publish = (patch: Partial<ScanState>) => {
      current = { ...current, ...patch };
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        setState({ key, ...current });
      });
    };

    loadScan(key, {
      onSweep(_sweep, volume, progress) {
        publish({
          ...progress,
          firstRadialsMs:
            current.firstRadialsMs ?? performance.now() - startedAt,
          revision: current.revision + 1,
          volume,
        });
      },
      signal: controller.signal,
    }).then(
      (volume) => {
        publish({
          revision: current.revision + 1,
          status: "done",
          totalMs: performance.now() - startedAt,
          volume,
        });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("Radar scan failed:", error);
        publish({ error: "Couldn’t load this scan.", status: "failed" });
      },
    );

    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
    };
  }, [key]);

  return state.key === key ? state : emptyState;
}
export type useScan = typeof useScan;

const emptyState = createScanState();

/**
 * The scans leading up to a moment. Without a fixed end it follows the radar,
 * checking for a new scan every minute while the page is visible.
 */
export function useScans(station: string, until: null | number) {
  const [state, setState] = React.useState<{
    error: null | string;
    scans: null | Scan[];
  }>({ error: null, scans: null });

  React.useEffect(() => {
    const controller = new AbortController();

    const refresh = async () => {
      try {
        const scans = await listScans(station, {
          count: loopLength,
          signal: controller.signal,
          until: until ?? Date.now(),
        });
        setState((previous) =>
          previous.scans?.at(-1)?.key === scans.at(-1)?.key &&
          previous.scans?.length === scans.length
            ? { ...previous, error: null }
            : { error: null, scans },
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Radar scan list failed:", error);
        setState((previous) => ({
          ...previous,
          error: "Couldn’t reach the radar archive.",
        }));
      }
    };

    void refresh();
    if (until !== null) return () => controller.abort();

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const interval = setInterval(refreshWhenVisible, refreshMilliseconds);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [station, until]);

  return state;
}
export type useScans = typeof useScans;
