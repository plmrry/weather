"use client";

import * as d3 from "d3";
import React from "react";

function useReadStream() {
  const [lines, setLines] = React.useState<any[]>([]);
  const readStream = React.useCallback(async (stream: ReadableStream) => {
    if (stream.locked) return;
    const piped = stream.pipeThrough(
      new TextDecoderStream("utf-8", { fatal: true }),
    );
    for await (const chunk of piped) {
      const lines = chunk.split("\n").filter(Boolean);
      for (const line of lines) {
        setLines((lines) => [...lines, line]);
      }
    }
  }, []);
  return {
    lines,
    readStream,
  };
}

export function NexradFileClient(props: { fileKey?: string }) {
  const fetchStream = React.useCallback(async () => {
    if (!props.fileKey) return undefined;
    const url = `/v2/radials/${props.fileKey}`;
    console.log("url", url);
    const request = await fetch(url);
    if (!request.body) return undefined;
    return request.body;
  }, [props.fileKey]);

  const { lines, readStream } = useReadStream();

  React.useEffect(() => {
    void fetchStream().then((stream) => {
      if (stream) void readStream(stream);
    });
  }, [fetchStream, readStream]);

  return (
    <div className="w-[calc(100dvw-2rem)] max-w-3xl space-y-3">
      <div className="font-mono text-xs wrap-anywhere text-muted-foreground">
        {props.fileKey}
      </div>
      <ElevationChart lines={lines} />
    </div>
  );
}
export type NexradFileClient = typeof NexradFileClient;

function ElevationChart(props: { lines: string[] }) {
  const { elevationGrid, elevationTicks } = React.useMemo(() => {
    const minimum = 0;
    const maximum = 7;
    const tickCount = maximum - minimum;
    const scale = d3.scaleLinear([minimum, maximum], [0, 100]).nice(tickCount);
    const formatTick = scale.tickFormat(tickCount);

    return {
      elevationGrid: d3
        .range(minimum, maximum + 1)
        .map((value) => 100 - scale(value)),
      elevationTicks: scale.ticks(tickCount).map((tick) => ({
        label: `${formatTick(tick)}°`,
        position: 100 - scale(tick),
      })),
    };
  }, []);

  const [first, last] = React.useMemo(() => {
    function* timestamps() {
      let pending = "";
      for (const line of props.lines) {
        if (line.startsWith("{")) pending = "";
        pending += line;
        if (!pending.endsWith("}")) continue;

        const record = pending;
        pending = "";
        try {
          const { timestamp } = JSON.parse(record) as { timestamp?: unknown };
          if (typeof timestamp === "number" && Number.isFinite(timestamp)) {
            yield timestamp;
          }
        } catch {
          continue;
        }
      }
    }

    return d3.extent(timestamps());
  }, [props.lines]);

  const timeTicks = React.useMemo(() => {
    if (first === undefined || last === undefined) return [];

    const tickCount = 4;
    const domainEnd = Math.max(last, first + tickCount * 1_000);
    const scale = d3.scaleUtc([first, domainEnd], [0, 100]).nice(tickCount);
    const ticks = scale.ticks(tickCount);
    const formatTick = scale.tickFormat(tickCount, "%H:%M:%S");
    const compactLabelStep = Math.max(1, Math.ceil((ticks.length - 1) / 3));

    return ticks.map((tick, index) => ({
      compactHidden: index % compactLabelStep !== 0,
      label: formatTick(tick),
      position: scale(tick),
      timestamp: +tick,
    }));
  }, [first, last]);

  return (
    <figure
      aria-label="UTC time on the x-axis and elevation in degrees on the y-axis"
      className="relative h-80 overflow-hidden rounded-lg border border-border bg-card ps-16 pe-10.5 pbs-4 pbe-12.5 font-mono text-xs text-muted-foreground"
    >
      <div
        aria-hidden="true"
        className="absolute inset-s-3 inset-bs-1/2 -translate-1/2 -rotate-90 whitespace-nowrap text-foreground"
      >
        Elevation (°)
      </div>
      <div className="@container relative size-full">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {elevationGrid.map((position) => (
            <div
              className="absolute inset-x-0 h-px bg-border"
              key={position}
              style={{ insetBlockStart: `${position}%` }}
            />
          ))}
          {elevationTicks.map((tick) => (
            <div
              className="absolute inset-e-full me-2 -translate-y-1/2"
              key={tick.label}
              style={{ insetBlockStart: `${tick.position}%` }}
            >
              {tick.label}
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {timeTicks.map((tick) => (
            <div
              className="absolute inset-y-0 w-px bg-border"
              key={tick.timestamp}
              style={{ insetInlineStart: `${tick.position}%` }}
            >
              <div
                className="absolute inset-s-0 inset-bs-full mbs-2 -translate-x-1/2 whitespace-nowrap @max-md:data-compact-hidden:hidden"
                data-compact-hidden={tick.compactHidden || undefined}
              >
                {tick.label}
              </div>
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 inset-bs-full mbs-7 text-center text-foreground"
        >
          Time (UTC)
        </div>
      </div>
    </figure>
  );
}
