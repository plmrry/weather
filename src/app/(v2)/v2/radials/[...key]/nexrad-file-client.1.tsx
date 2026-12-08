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

const yMin = 0;
const yMax = 7;

const yDomain: [number, number] = [yMin, yMax];
const yRange: [number, number] = [100, 0];

const yNumTicks = 5;

const yScale = d3.scaleLinear(yDomain, yRange).nice(yNumTicks);

const yTickFormat = (d: number) => yScale.tickFormat(yNumTicks)(d) + "°";

const yTicks = yScale.ticks(yNumTicks);

const xMin = new Date(`2026-12-08T00:00:00Z`);
const xMax = new Date(+xMin + 1e3 * 1e3);

const xDomain: [Date, Date] = [xMin, xMax];
const xRange: [number, number] = [0, 100];

const xNumTicks = 4;

const xScale = d3.scaleUtc(xDomain, xRange).nice(xNumTicks);

const xTickFormat = xScale.tickFormat(xNumTicks, "%H:%M:%S");

const xTicks = xScale.ticks(xNumTicks);

function ElevationChart(props: { lines: string[] }) {
  // const [first, last] = React.useMemo(() => {
  //   function* timestamps() {
  //     let pending = "";
  //     for (const line of props.lines) {
  //       if (line.startsWith("{")) pending = "";
  //       pending += line;
  //       if (!pending.endsWith("}")) continue;

  //       const record = pending;
  //       pending = "";
  //       try {
  //         const { timestamp } = JSON.parse(record) as { timestamp?: unknown };
  //         if (typeof timestamp === "number" && Number.isFinite(timestamp)) {
  //           yield timestamp;
  //         }
  //       } catch {
  //         continue;
  //       }
  //     }
  //   }

  //   return d3.extent(timestamps());
  // }, [props.lines]);

  // const timeTicks = React.useMemo(() => {
  //   if (first === undefined || last === undefined) return [];

  //   const tickCount = 4;
  //   const domainEnd = Math.max(last, first + tickCount * 1_000);
  //   const scale = d3.scaleUtc([first, domainEnd], [0, 100]).nice(tickCount);
  //   const ticks = scale.ticks(tickCount);
  //   const formatTick = scale.tickFormat(tickCount, "%H:%M:%S");
  //   const compactLabelStep = Math.max(1, Math.ceil((ticks.length - 1) / 3));

  //   return ticks.map((tick, index) => ({
  //     compactHidden: index % compactLabelStep !== 0,
  //     label: formatTick(tick),
  //     position: scale(tick),
  //     timestamp: +tick,
  //   }));
  // }, [first, last]);

  return (
    <figure
      aria-label="UTC time on the x-axis and elevation in degrees on the y-axis"
      className="relative h-80 overflow-hidden rounded-lg border border-border bg-card ps-16 pe-10.5 pbs-4 pbe-12.5 font-mono text-xs text-muted-foreground"
    >
      <div className="@container relative size-full">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {yTicks.map((tick) => (
            <div
              className="absolute inset-x-0 h-px bg-border"
              key={tick}
              style={{ insetBlockStart: `${yScale(tick)}%` }}
            />
          ))}
          {yTicks.map((tick) => (
            <div
              className="absolute inset-e-full me-2 -translate-y-1/2"
              key={tick}
              style={{ insetBlockStart: `${yScale(tick)}%` }}
            >
              {yTickFormat(tick)}
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {xTicks.map((tick) => (
            <div
              className="absolute inset-y-0 w-px bg-border"
              key={tick.toString()}
              style={{ insetInlineStart: `${xScale(tick)}%` }}
            >
              <div className="absolute inset-s-0 inset-bs-full mbs-2 -translate-x-1/2 whitespace-nowrap @max-md:data-compact-hidden:hidden">
                {xTickFormat(tick)}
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
