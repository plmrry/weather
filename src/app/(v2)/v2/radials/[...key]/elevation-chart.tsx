"use client";

import * as d3 from "d3";
import React from "react";
import type { NexradElevations } from "#/app/(v2)/v2/fetch-nexrad-radials-stream";
import { reflectivityDomain } from "#/app/(v2)/v2/reflectivity-domain";
import { getBeamHeight } from "#/get-beam-height";
import { readNdjsonBatches } from "#/read-ndjson";
import { saveRadarScanStats } from "../../use-radar-scan-stats";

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
const elevationTickFormat = yScale.tickFormat(yNumTicks);
const elevationTicks = yScale.ticks(yNumTicks).map((tick) => ({
  label: elevationTickFormat(tick) + "°",
  position: yScale(tick),
}));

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

type RadialSample = {
  color: string;
  radialElevation: number;
} & Pick<NexradElevations[number], "timestamp">;

type AxisTick = { label: string; position: number };

const reflectivityScale = d3
  .scaleSequential(reflectivityDomain, d3.interpolateViridis)
  .clamp(true)
  .unknown(d3.interpolateViridis(0));
const reflectivityPixels = new Map(
  d3
    .quantize(reflectivityScale.interpolator(), 256)
    .map((color) => [color, d3.rgb(color)] as const),
);
const reflectivityGradient = `linear-gradient(to right, ${d3
  .quantize(reflectivityScale.interpolator(), 21)
  .join(", ")})`;

const sampleLimit = 2048;
let nextRenderMeasure = 0;

function createDistanceScale(maxDistanceKm: number, range: [number, number]) {
  return d3
    .scaleLinear([-maxDistanceKm, maxDistanceKm], range)
    .nice(xNumTicks)
    .clamp(true);
}

function getMaxAxisDistance(header: string | null) {
  const [min, max] = header?.split(",").map(Number) ?? [];
  return Number.isFinite(min) &&
    Number.isFinite(max) &&
    min <= 0 &&
    max >= 0 &&
    min < max
    ? Math.max(-min, max)
    : null;
}

function getDistanceTicks(
  scale: d3.ScaleLinear<number, number> | null,
  directions: ["W", "E"] | ["S", "N"],
  zeroLabel: string,
  tickLimitKm: number | null = null,
) {
  if (scale === null) return [];

  const tickScale =
    tickLimitKm === null
      ? scale
      : scale.copy().domain([-tickLimitKm, tickLimitKm]);
  const formatTick = tickScale.tickFormat(xNumTicks);
  return tickScale.ticks(xNumTicks).map((distanceKm) => ({
    label:
      distanceKm === 0
        ? zeroLabel
        : `${formatTick(Math.abs(distanceKm))} ${directions[distanceKm < 0 ? 0 : 1]}`,
    position: scale(distanceKm),
  }));
}

function createHeightScale(maxHeightKm: number) {
  return d3.scaleLinear([0, maxHeightKm], yRange).nice(yNumTicks).clamp(true);
}

function drawGatePoint(
  image: ImageData,
  x: number,
  y: number,
  color: d3.RGBColor,
) {
  const offset = (y * image.width + x) * 4;
  image.data[offset] = color.r;
  image.data[offset + 1] = color.g;
  image.data[offset + 2] = color.b;
  image.data[offset + 3] = 255;
}

function measureRenderDuration(start: number, end: number) {
  if (
    typeof PerformanceObserver === "undefined" ||
    !PerformanceObserver.supportedEntryTypes?.includes("measure")
  ) {
    return null;
  }

  const name = `radar-render-${nextRenderMeasure++}`;
  let observer: PerformanceObserver | undefined;
  try {
    observer = new PerformanceObserver(() => {});
    observer.observe({ type: "measure" });
    performance.measure(name, { start, end });
    return (
      observer.takeRecords().find((entry) => entry.name === name)?.duration ??
      null
    );
  } catch {
    return null;
  } finally {
    observer?.disconnect();
    performance.clearMeasures?.(name);
  }
}

function getReflectivityPercentiles(counts: Map<number, number>) {
  const bins = d3.sort(counts, ([reflectivity]) => reflectivity);
  const cumulativeCounts = d3.cumsum(bins, ([, count]) => count);
  const total = cumulativeCounts.at(-1) ?? 0;

  function quantile(p: number) {
    if (total === 0) return null;

    const rank = (total - 1) * p;
    const lowerRank = Math.floor(rank);
    const upperRank = Math.ceil(rank);
    const [lower] = bins[d3.bisectRight(cumulativeCounts, lowerRank)];
    const [upper] = bins[d3.bisectRight(cumulativeCounts, upperRank)];

    return lower + (upper - lower) * (rank - lowerRank);
  }

  return { p10: quantile(0.1), p50: quantile(0.5), p90: quantile(0.9) };
}

export function ElevationChart(props: {
  fileKey: string;
  geography?: React.ReactNode;
}) {
  const [progress, setProgress] = React.useState<{
    count: number;
    eastWestScale: d3.ScaleLinear<number, number> | null;
    maxBeamHeightKm: number | null;
    maxNorthSouthDistanceKm: number | null;
    timeDomain: [number, number] | null;
  }>({
    count: 0,
    eastWestScale: null,
    maxBeamHeightKm: null,
    maxNorthSouthDistanceKm: null,
    timeDomain: null,
  });
  const fetchFinished = React.useRef(false);
  const elevationCanvas = React.useRef<HTMLCanvasElement>(null);
  const profileCanvas = React.useRef<HTMLCanvasElement>(null);
  const radialCanvas = React.useRef<HTMLCanvasElement>(null);
  const samples = React.useRef<RadialSample[]>([]);

  const { xScale, timeTicks } = React.useMemo(() => {
    const xScale = d3
      .scaleUtc(progress.timeDomain ?? [0, 0], xRange)
      .nice(xNumTicks);
    const formatTick = xScale.tickFormat(xNumTicks, "%H:%M:%S");
    const ticks = progress.timeDomain ? xScale.ticks(xNumTicks) : [];
    return {
      xScale,
      timeTicks: ticks.map((tick) => ({
        label: formatTick(tick),
        position: xScale(tick),
      })),
    };
  }, [progress.timeDomain]);

  const distanceTicks = React.useMemo(
    () => getDistanceTicks(progress.eastWestScale, ["W", "E"], "0 (radar)"),
    [progress.eastWestScale],
  );

  const northSouthTicks = React.useMemo(
    () =>
      getDistanceTicks(
        progress.eastWestScale?.copy().range(yRange) ?? null,
        ["S", "N"],
        "0",
        progress.maxNorthSouthDistanceKm,
      ),
    [progress.eastWestScale, progress.maxNorthSouthDistanceKm],
  );

  const heightTicks = React.useMemo(() => {
    if (progress.maxBeamHeightKm === null) return [];

    const scale = createHeightScale(progress.maxBeamHeightKm);
    const formatTick = scale.tickFormat(yNumTicks);
    return scale.ticks(yNumTicks).map((tick) => ({
      label: formatTick(tick),
      position: scale(tick),
    }));
  }, [progress.maxBeamHeightKm]);

  React.useLayoutEffect(() => {
    const elevationContext = elevationCanvas.current?.getContext("2d");
    if (elevationContext) {
      const canvas = elevationContext.canvas;
      elevationContext.clearRect(0, 0, canvas.width, canvas.height);

      if (progress.timeDomain) {
        for (const sample of samples.current) {
          if (sample.timestamp === null) continue;

          const x = (xScale(sample.timestamp) / 100) * canvas.width;
          const y = (yScale(yAccessor(sample)) / 100) * canvas.height;
          elevationContext.fillStyle = sample.color;
          elevationContext.fillRect(x - 1, y - 1, 2, 2);
        }
      }
    }
  }, [progress, xScale]);

  const fetchStream = React.useEffectEvent(async (signal: AbortSignal) => {
    samples.current = [];
    setProgress({
      count: 0,
      eastWestScale: null,
      maxBeamHeightKm: null,
      maxNorthSouthDistanceKm: null,
      timeDomain: null,
    });

    const radialContext = radialCanvas.current?.getContext("2d");
    const radialImage = radialContext?.createImageData(
      radialContext.canvas.width,
      radialContext.canvas.height,
    );
    radialContext?.clearRect(
      0,
      0,
      radialContext.canvas.width,
      radialContext.canvas.height,
    );
    const profileContext = profileCanvas.current?.getContext("2d");
    const profileImage = profileContext?.createImageData(
      profileContext.canvas.width,
      profileContext.canvas.height,
    );
    profileContext?.clearRect(
      0,
      0,
      profileContext.canvas.width,
      profileContext.canvas.height,
    );

    let received = 0;
    let pointsRendered = 0;
    let publishedPoints = 0;
    let profileDirty = false;
    let renderStartedAt: number | null = null;
    let renderEndedAt: number | null = null;
    let lastUpdate = -Infinity;
    let lastYield = performance.now();
    let eastWestScale: d3.ScaleLinear<number, number> | null = null;
    let maxBeamHeightKm: number | null = null;
    let maxNorthSouthDistanceKm: number | null = null;
    let timeDomain: [number, number] | null = null;
    let firstTimestamp = Infinity;
    let lastTimestamp = -Infinity;
    const reflectivityCounts = new Map<number, number>();
    let previousRadial: number | undefined;
    let previousSweep: number | undefined;
    let direction: [number, number] | null = null;
    let tiltCosine = 0;
    let tiltSine = 0;

    function publishProgress() {
      if (radialImage && radialContext && pointsRendered !== publishedPoints) {
        radialContext.putImageData(radialImage, 0, 0);
        renderEndedAt = performance.now();
        publishedPoints = pointsRendered;
      }
      if (profileImage && profileContext && profileDirty) {
        profileContext.putImageData(profileImage, 0, 0);
        profileDirty = false;
      }
      setProgress({
        count: received,
        eastWestScale,
        maxBeamHeightKm,
        maxNorthSouthDistanceKm,
        timeDomain,
      });
    }

    try {
      const url = new URL(window.location.href);
      url.pathname = `/v2/stream/${props.fileKey}`;
      const response = await fetch(url, { signal });
      signal.throwIfAborted();
      if (!response.ok || !response.body) {
        throw new Error("Missing stream response.");
      }

      const maxDistanceKm = Number(
        response.headers.get("X-Radar-Max-Distance-Km"),
      );
      if (Number.isFinite(maxDistanceKm) && maxDistanceKm > 0) {
        eastWestScale = createDistanceScale(maxDistanceKm, xRange);
      }
      const northSouthScale = eastWestScale?.copy().range(yRange);
      maxNorthSouthDistanceKm = getMaxAxisDistance(
        response.headers.get("X-Radar-North-South-Distance-Domain"),
      );
      const heightLimit = Number(
        response.headers.get("X-Radar-Max-Beam-Height-Km"),
      );
      if (Number.isFinite(heightLimit) && heightLimit > 0) {
        maxBeamHeightKm = heightLimit;
      }
      const heightScale =
        maxBeamHeightKm === null ? null : createHeightScale(maxBeamHeightKm);
      const antennaHeight = Number(
        response.headers.get("X-Radar-Antenna-Height-Km"),
      );
      const antennaHeightKm =
        Number.isFinite(antennaHeight) && antennaHeight >= 0
          ? antennaHeight
          : 0;
      const timeDomainHeader = response.headers.get("X-Radar-Time-Domain");
      if (timeDomainHeader) {
        const [start, end] = timeDomainHeader.split(",").map(Number);
        if (Number.isFinite(start) && Number.isFinite(end) && start <= end) {
          timeDomain = [start, end];
        }
      }
      if (
        timeDomain ||
        eastWestScale ||
        maxNorthSouthDistanceKm !== null ||
        maxBeamHeightKm !== null
      ) {
        publishProgress();
      }

      for await (const batch of readNdjsonBatches(response.body)) {
        signal.throwIfAborted();
        if (batch.length > 0) renderStartedAt ??= performance.now();
        received += batch.length;

        for (const gate of batch as NexradElevations) {
          if (Number.isFinite(gate.reflectivity)) {
            const count = reflectivityCounts.get(gate.reflectivity) ?? 0;
            reflectivityCounts.set(gate.reflectivity, count + 1);
          }

          if (
            !timeDomain &&
            gate.timestamp !== null &&
            Number.isFinite(gate.timestamp)
          ) {
            firstTimestamp = Math.min(firstTimestamp, gate.timestamp);
            lastTimestamp = Math.max(lastTimestamp, gate.timestamp);
          }

          const firstGate =
            gate.radialIndex !== previousRadial ||
            gate.sweepIndex !== previousSweep;
          if (firstGate) {
            previousRadial = gate.radialIndex;
            previousSweep = gate.sweepIndex;
            const azimuth = angleAccessor(gate);
            direction =
              azimuth === null ? null : d3.pointRadial(angleScale(azimuth), 1);
            const tilt =
              gate.radialElevation === null
                ? NaN
                : angleScale(gate.radialElevation);
            tiltCosine = Math.cos(tilt);
            tiltSine = Math.sin(tilt);
          }

          const color = reflectivityScale(gate.reflectivity);
          if (eastWestScale && direction && Number.isFinite(gate.distanceKm)) {
            const pixelColor = reflectivityPixels.get(color) ?? d3.rgb(color);
            const x = eastWestScale(direction[0] * gate.distanceKm);
            if (radialImage && northSouthScale) {
              const y = northSouthScale(-direction[1] * gate.distanceKm);
              const column = Math.round((x / 100) * (radialImage.width - 1));
              const row = Math.round((y / 100) * (radialImage.height - 1));
              drawGatePoint(radialImage, column, row, pixelColor);
              pointsRendered += 1;
            }

            if (profileImage && heightScale && tiltCosine > 0) {
              const rangeKm = gate.distanceKm / tiltCosine;
              const heightKm =
                getBeamHeight(rangeKm, tiltSine) + antennaHeightKm;
              if (Number.isFinite(heightKm) && heightKm >= 0) {
                const y = heightScale(heightKm);
                const column = Math.round((x / 100) * (profileImage.width - 1));
                const row = Math.round((y / 100) * (profileImage.height - 1));
                drawGatePoint(profileImage, column, row, pixelColor);
                profileDirty = true;
              }
            }
          }

          if (
            !firstGate ||
            gate.radialElevation === null ||
            samples.current.length >= sampleLimit
          ) {
            continue;
          }

          samples.current.push({
            color,
            radialElevation: gate.radialElevation,
            timestamp: gate.timestamp,
          });
        }

        const now = performance.now();
        if (now - lastUpdate >= 125) {
          lastUpdate = now;
          publishProgress();
        }

        if (now - lastYield >= 16) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          lastYield = performance.now();
        }
      }
    } catch (error) {
      if (!signal.aborted) {
        console.error("Could not read the radar stream.", error);
      }
      return;
    } finally {
      if (!signal.aborted) {
        fetchFinished.current = true;
        publishProgress();
      }
    }

    if (signal.aborted) return;

    saveRadarScanStats(props.fileKey, {
      pointsRendered,
      renderDurationMs:
        renderStartedAt !== null && renderEndedAt !== null
          ? measureRenderDuration(renderStartedAt, renderEndedAt)
          : null,
      timeDomain:
        timeDomain ??
        (firstTimestamp <= lastTimestamp
          ? [firstTimestamp, lastTimestamp]
          : null),
      ...getReflectivityPercentiles(reflectivityCounts),
    });
  });

  React.useEffect(() => {
    if (fetchFinished.current) return;

    const request = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchStream(request.signal);
    }, 1000);

    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, []);

  const elevationFigure = (chart: {
    canvasRef: React.Ref<HTMLCanvasElement>;
    label: string;
    xAxisLabel: string;
    xTicks: AxisTick[];
    yAxisLabel?: string;
    yTicks: AxisTick[];
  }) => (
    <figure
      className="flex h-80 flex-col overflow-visible rounded-lg border border-border bg-card ps-7 pe-8 pbs-4 pbe-2 font-mono text-xs text-muted-foreground data-distance-axis:pe-15 sm:ps-16 sm:pe-10.5 sm:pbe-4 sm:data-distance-axis:pe-24"
      data-distance-axis={chart.yAxisLabel ? true : undefined}
    >
      <div className="relative min-h-0 flex-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {chart.yTicks.map((tick) => (
            <div
              className="absolute inset-x-0 h-px bg-border"
              key={tick.position}
              style={{ insetBlockStart: `${tick.position}%` }}
            />
          ))}
          {chart.yTicks.map((tick) => (
            <div
              className="absolute inset-s-full ms-2 -translate-y-1/2 whitespace-nowrap"
              key={tick.position}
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
          {chart.xTicks.map((tick) => (
            <div
              className="absolute inset-y-0 w-px -translate-x-1/2 bg-border"
              key={tick.position}
              style={{ insetInlineStart: `${tick.position}%` }}
            />
          ))}
        </div>
        {chart.yAxisLabel && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-s-full inset-bs-1/2 ms-10 -translate-y-1/2 whitespace-nowrap text-foreground sm:ms-18"
          >
            <span className="block [writing-mode:vertical-rl]">
              {chart.yAxisLabel}
            </span>
          </div>
        )}
        <canvas
          aria-label={chart.label}
          className="pointer-events-none absolute inset-0 z-10 size-full"
          height={320}
          ref={chart.canvasRef}
          role="img"
          width={768}
        />
      </div>
      <ChartXAxis label={chart.xAxisLabel} ticks={chart.xTicks} />
    </figure>
  );

  return (
    <>
      <div>DATA: {progress.count.toLocaleString("en-US")}</div>
      <div className="grid max-w-80 gap-1 text-xs text-muted-foreground">
        <div>Reflectivity (dBZ)</div>
        <div
          aria-hidden="true"
          className="h-2 rounded-sm"
          style={{ backgroundImage: reflectivityGradient }}
        />
        <div className="flex justify-between tabular-nums">
          <span>{reflectivityDomain[0]}</span>
          <span>{reflectivityDomain[1]}</span>
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-10">
        <section>
          <h3 className="mbe-2 text-sm font-semibold">
            Time x Elevation x Reflectivity
          </h3>
          {elevationFigure({
            canvasRef: elevationCanvas,
            label: "Sampled elevation points over time",
            xAxisLabel: "Time (UTC)",
            xTicks: timeTicks,
            yTicks: elevationTicks,
          })}
        </section>
        <section>
          <h3 className="mbe-2 text-sm font-semibold">
            Distance x Height x Reflectivity
          </h3>
          {elevationFigure({
            canvasRef: profileCanvas,
            label: "North-facing estimated beam height by east–west distance",
            xAxisLabel: "East–west distance (km)",
            xTicks: distanceTicks,
            yAxisLabel: "Est. height above ground (km)",
            yTicks: heightTicks,
          })}
        </section>
        <section>
          <h3 className="mbe-2 text-sm font-semibold">
            Distance x Distance x Reflectivity
          </h3>
          <RadialDegreeChart
            canvasRef={radialCanvas}
            eastWestTicks={distanceTicks}
            geography={props.geography}
            northSouthTicks={northSouthTicks}
            plotRadiusKm={progress.eastWestScale?.domain()[1]}
          />
        </section>
      </div>
    </>
  );
}
export type ElevationChart = typeof ElevationChart;

function ChartXAxis(props: { label: string; ticks: AxisTick[] }) {
  return (
    <div className="@container">
      <div
        aria-hidden="true"
        className="relative h-6 border-t border-border @max-sm:h-10"
      >
        {props.ticks.map((tick, index) => (
          <div
            className="group absolute inset-bs-0 flex -translate-x-1/2 flex-col items-center whitespace-nowrap"
            data-compact-hidden={
              props.ticks.length > 5 &&
              tick.position !== 50 &&
              index > 0 &&
              index < props.ticks.length - 1
                ? true
                : undefined
            }
            key={tick.position}
            style={{ insetInlineStart: `${tick.position}%` }}
          >
            <span className="h-1 w-px bg-border" />
            <span className="@max-sm:group-even:mt-4 @max-3xs:group-data-compact-hidden:hidden">
              {tick.label}
            </span>
          </div>
        ))}
      </div>
      <div className="text-center text-foreground">{props.label}</div>
    </div>
  );
}

export function RadialDegreeChart(props: {
  canvasRef?: React.Ref<HTMLCanvasElement>;
  eastWestTicks?: AxisTick[];
  geography?: React.ReactNode;
  northSouthTicks?: AxisTick[];
  plotRadiusKm?: number;
  radials?: Pick<
    NexradElevations[number],
    "azimuth" | "radialElevation" | "radialIndex" | "sweepIndex"
  >[];
}) {
  const center = 50;
  const geographyClipId = React.useId();
  const ringRadii = props.eastWestTicks?.length
    ? props.eastWestTicks
        .filter((tick) => tick.position > center)
        .map((tick) => tick.position - center)
    : radiusTicks.map((radius) => radiusScale(radius));
  const gridOffsets = ringRadii
    .filter((radius) => radius > 0)
    .flatMap((radius) => [-radius, radius]);

  return (
    <>
      <figure className="overflow-visible rounded-lg border border-border bg-card ps-5 pe-20 pbs-8 pbe-3 font-mono text-xs text-muted-foreground sm:ps-16 sm:pe-24">
        <div className="relative aspect-square w-full">
          <svg
            className="size-full fill-current"
            role="img"
            vectorEffect="non-scaling-stroke"
            viewBox="0 0 100 100"
          >
            {props.geography && props.plotRadiusKm ? (
              <>
                <defs>
                  <clipPath id={geographyClipId}>
                    <circle cx={center} cy={center} r={center} />
                  </clipPath>
                </defs>
                <g aria-hidden="true" clipPath={`url(#${geographyClipId})`}>
                  <g
                    transform={`translate(${center}, ${center}) scale(${center / props.plotRadiusKm})`}
                  >
                    {props.geography}
                  </g>
                </g>
              </>
            ) : null}
            <g
              transform={`translate(${center}, ${center})`}
              vectorEffect="non-scaling-stroke"
            >
              <g
                aria-hidden="true"
                className="stroke-current"
                strokeOpacity={0.25}
              >
                {gridOffsets.map((offset) => (
                  <React.Fragment key={offset}>
                    <line
                      vectorEffect="non-scaling-stroke"
                      x1={offset}
                      x2={offset}
                      y1={-center}
                      y2={center}
                    />
                    <line
                      vectorEffect="non-scaling-stroke"
                      x1={-center}
                      x2={center}
                      y1={offset}
                      y2={offset}
                    />
                  </React.Fragment>
                ))}
              </g>
              {ringRadii.map((radius) => (
                <circle
                  className="fill-none stroke-current"
                  key={radius}
                  r={radius}
                  strokeOpacity={0.25}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {angleTicks.map((degrees) => (
                <line
                  className="stroke-current"
                  key={degrees}
                  strokeOpacity={0.25}
                  vectorEffect="non-scaling-stroke"
                  x1={0}
                  x2={
                    d3.pointRadial(
                      angleScale(degrees),
                      radiusScale(radiusMin),
                    )[0]
                  }
                  y1={0}
                  y2={
                    d3.pointRadial(
                      angleScale(degrees),
                      radiusScale(radiusMin),
                    )[1]
                  }
                />
              ))}
            </g>
          </svg>
          <canvas
            aria-label="Sampled reflectivity gates by distance and azimuth"
            className="pointer-events-none absolute inset-0 z-10 size-full"
            height={512}
            ref={props.canvasRef}
            role="img"
            width={512}
          />
          <div aria-hidden="true" className="font-semibold text-foreground">
            <span className="absolute inset-s-1/2 inset-be-full mbe-1 -translate-x-1/2">
              N
            </span>
            <span className="absolute inset-s-1/2 inset-bs-full mbs-1 -translate-x-1/2">
              S
            </span>
            <span className="absolute inset-e-full inset-bs-1/2 me-1 -translate-y-1/2">
              W
            </span>
            <span className="absolute inset-s-full inset-bs-1/2 ms-1 -translate-y-1/2">
              E
            </span>
          </div>
          <div
            aria-hidden="true"
            className="absolute inset-y-0 inset-s-full ms-3.5 border-s border-border sm:ms-5"
          >
            {props.northSouthTicks?.map((tick) => (
              <div
                className="absolute inset-s-0 flex -translate-y-1/2 items-center gap-1 leading-3 whitespace-nowrap"
                key={tick.position}
                style={{ insetBlockStart: `${tick.position}%` }}
              >
                <span className="h-px w-1 bg-border" />
                {tick.label}
              </div>
            ))}
          </div>
          <div className="absolute inset-s-full inset-bs-1/2 ms-15 -translate-y-1/2 whitespace-nowrap text-foreground sm:ms-18">
            <span className="block [writing-mode:vertical-rl]">
              North–south distance (km)
            </span>
          </div>
        </div>
        <div className="mbs-6">
          <ChartXAxis
            label="East–west distance (km)"
            ticks={props.eastWestTicks ?? []}
          />
        </div>
      </figure>
    </>
  );
}
export type RadialDegreeChart = typeof RadialDegreeChart;
