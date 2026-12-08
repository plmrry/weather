"use client";

import * as d3 from "d3";
import React from "react";
import type { NexradElevations } from "#/app/(v2)/v2/fetch-nexrad-radials-stream";

async function* batchChunks<T>(source: AsyncIterable<T>, batchSize: number) {
  let batch: T[] = [];

  for await (const chunk of source) {
    batch.push(chunk);

    if (batch.length === batchSize) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      yield batch;
      batch = [];
    }
  }

  if (batch.length > 0) {
    yield batch;
  }
}

const yAccessor = (d: { radialElevation: number }) => d.radialElevation;
const yMin = 0;
const yMax = 7;
const yDomain: [number, number] = [yMin, yMax];
const yRange: [number, number] = [100, 0];
const yNumTicks = 5;
const yScale = d3.scaleLinear(yDomain, yRange).nice(yNumTicks);
const yTicks = yScale.ticks(yNumTicks);
const yTickFormat = (d: number) => yScale.tickFormat(yNumTicks)(d) + "°";

const xAccessor = (d: { timestamp: number }) => new Date(d.timestamp);
const xRange: [number, number] = [0, 100];
const xNumTicks = 6;

const angleAccessor = (radial: { azimuth: null | number }) => radial.azimuth;
const angleMin = 0;
const angleMax = 360;
const angleDomain: [number, number] = [angleMin, angleMax];
const angleRange: [number, number] = [0, Math.PI * 2];
const angleNumTicks = 16;
const angleScale = d3.scaleLinear(angleDomain, angleRange);
const angleTicks = d3.range(0, 360, 360 / angleNumTicks);
const angleTickFormat = (d: number) =>
  angleScale.tickFormat(angleNumTicks, "d")(d) + "°";

const radiusAccessor = (d: { radialElevation: null | number }) =>
  d.radialElevation;
const radiusMin = 0;
const radiusMax = 90;
const radiusDomain: [number, number] = [radiusMin, radiusMax];
const radiusRange: [number, number] = [50, 0];
const radiusNumTicks = 4;
const radiusScale = d3
  .scaleLinear(radiusDomain, radiusRange)
  .nice(radiusNumTicks);
const radiusTicks = radiusScale.ticks(radiusNumTicks);
const radiusTickFormat = (d: number) =>
  radiusScale.tickFormat(radiusNumTicks)(d) + "°";

const lineRadialGenerator = d3
  .lineRadial<{
    azimuth: null | number;
    radialElevation: null | number;
  }>()
  .angle((d) => angleScale(angleAccessor(d) ?? 0))
  .radius((d) => radiusScale(radiusAccessor(d) ?? 0));

export function ElevationChart() {
  const [stream, setStream] = React.useState<null | ReadableStream<string>>(
    null,
  );

  const [data, setData] = React.useState<
    {
      azimuth: null | number;
      gateIndex: number;
      radialElevation: number;
      radialIndex: number;
      sweepIndex: number;
      timestamp: number;
    }[]
  >([]);

  const xExtent = d3.extent(data, xAccessor) as [Date, Date];

  const xDomain = xExtent;

  const xScale = d3.scaleUtc(xDomain, xRange).nice(xNumTicks);

  const xTicks = xScale.ticks(xNumTicks);

  const xTickFormat = xScale.tickFormat(xNumTicks, "%H:%M:%S");

  const readStream = React.useCallback(async (stream: ReadableStream) => {
    if (stream.locked) return;

    const decoded = stream.pipeThrough(new TextDecoderStream());

    for await (const chunks of decoded) {
      const frame = Promise.withResolvers<void>();

      requestAnimationFrame(() => {
        React.startTransition(() => {
          const lines = chunks.split("\n");
          const parsed: {
            azimuth: null | number;
            gateIndex: number;
            radialElevation: number;
            radialIndex: number;
            sweepIndex: number;
            timestamp: number;
          }[] = [];
          for (const line of lines) {
            try {
              const parsedLine = JSON.parse(line as any);
              parsed.push(parsedLine);
            } catch {}
          }
          setData((data) => [...data, ...parsed]);
          frame.resolve();
        });
      });

      await frame.promise;
    }
  }, []);

  React.useEffect(() => {
    if (!stream) return;
    void readStream(stream);
  }, [stream, readStream]);

  const elevationFigure = (
    <figure className="relative h-80 overflow-hidden rounded-lg border border-border bg-card ps-16 pe-10.5 pbs-4 pbe-12.5 font-mono text-xs text-muted-foreground">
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
        {data.map((point, index) => (
          <div
            className="absolute size-1 -translate-x-1/2 translate-y-1/2 rounded-full bg-primary"
            key={index}
            style={{
              insetBlockStart: `${yScale(yAccessor(point))}%`,
              insetInlineStart: `${xScale(xAccessor(point))}%`,
            }}
          />
        ))}
      </div>
    </figure>
  );

  return (
    <>
      <button
        className="cursor-pointer rounded border p-6 text-2xl"
        onClick={async () => {
          const href = window.location.href;
          const urlString = href.replace(`/radials/`, `/stream/`);
          const url = new URL(urlString);
          const request = new Request(url);
          const response = await fetch(request);
          if (!response.body) return;
          setStream(response.body as any);
        }}
      >
        FETCH
      </button>
      {elevationFigure}
      <RadialDegreeChart radials={data} />
    </>
  );
}

export function RadialDegreeChart(props: {
  radials: Pick<
    NexradElevations[number],
    "azimuth" | "gateIndex" | "radialElevation" | "radialIndex" | "sweepIndex"
  >[];
}) {
  const sampled = props.radials.filter((d, i) => i % 20 === 0);
  const line = lineRadialGenerator(sampled);
  return (
    <figure className="grid justify-items-center rounded-lg border border-border bg-card px-4 font-mono text-sm text-muted-foreground">
      <svg
        className="size-full fill-current"
        role="img"
        vectorEffect="non-scaling-stroke"
        viewBox="0 0 100 100"
      >
        <g transform={`translate(50, 50)`} vectorEffect="non-scaling-stroke">
          <path
            d={line ?? undefined}
            fill="none"
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
          />
          {sampled.map((radial) => {
            const radiusValue = radiusAccessor(radial);
            if (radiusValue === null) return null;
            const angleValue = angleAccessor(radial);
            if (angleValue === null) return null;
            const radius = radiusScale(radiusValue);
            const radians = angleScale(angleValue);
            const x1 = 0;
            const y1 = 0;
            const point = d3.pointRadial(radians, radius);
            const x2 = point[0];
            const y2 = point[1];
            return (
              <line
                className="stroke-current/10"
                key={`${radial.sweepIndex}:${radial.radialIndex}:${radial.gateIndex}`}
                vectorEffect="non-scaling-stroke"
                x1={x1}
                x2={x2}
                y1={y1}
                y2={y2}
              />
            );
          })}
          {sampled.map((radial) => {
            const radiusValue = radiusAccessor(radial);
            if (radiusValue === null) return null;
            const angleValue = angleAccessor(radial);
            if (angleValue === null) return null;
            const radius = radiusScale(radiusValue);
            const radians = angleScale(angleValue);
            const x1 = 0;
            const y1 = 0;
            const point = d3.pointRadial(radians, radius);
            const x2 = point[0];
            const y2 = point[1];
            return (
              <circle
                className="fill-current/10"
                key={`${radial.sweepIndex}:${radial.radialIndex}:${radial.gateIndex}`}
                r={2}
                transform={`translate(${x2}, ${y2})`}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
          {radiusTicks.map((radius) => (
            <circle
              className="fill-none stroke-current"
              key={radius}
              r={radiusScale(radius)}
              strokeOpacity={0.5}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {angleTicks.map((degrees) => (
            <line
              className="stroke-current"
              key={degrees}
              strokeOpacity={0.5}
              vectorEffect="non-scaling-stroke"
              x1={0}
              x2={
                d3.pointRadial(angleScale(degrees), radiusScale(radiusMin))[0]
              }
              y1={0}
              y2={
                d3.pointRadial(angleScale(degrees), radiusScale(radiusMin))[1]
              }
            />
          ))}
        </g>
      </svg>
    </figure>
  );
}
export type RadialDegreeChart = typeof RadialDegreeChart;
