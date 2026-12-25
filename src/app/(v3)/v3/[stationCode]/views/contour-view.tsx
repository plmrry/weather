"use client";
import React from "react";
import { Button } from "@base-ui/react/button";
import { geoPath, geoTransform } from "d3";
import { contours } from "d3-contour";
import { PauseIcon, PlayIcon } from "lucide-react";
import type { SiteLines } from "#/app/(v3)/v3/get-site-lines";
import type { Scan } from "#/nexrad/archive";
import type { WeatherGrid } from "#/nexrad/weather-grid";
import { Explain } from "#/app/(v3)/v3/explain";
import { motionExplanation } from "#/app/(v3)/v3/explanations";
import { toCompass } from "#/nexrad/geometry";
import { loadScan } from "#/nexrad/load-scan";
import {
  blendGrids,
  estimateMotion,
  gridSize,
  toWeatherGrid,
} from "#/nexrad/weather-grid";
import { PlainSlider } from "../controls";
import { useSize } from "../gate-canvas";
import { LoadingIndicator } from "../loading-indicator";
import { momentStyles } from "../moments";
import { formatTime } from "../time";
import { toPath } from "./plan-view";

const thresholds = [10, 20, 30, 40, 50, 60];
/** How far the contours go, and how much of that has to fit on screen. */
const gridRadiusKm = 300;
const visibleRadiusKm = 200;
const intervalMilliseconds = 450;
const holdIntervals = 2;
const parallelDownloads = 4;

const createContours = contours()
  .size([gridSize, gridSize])
  .thresholds(thresholds);

/** The last hour or so of storms as moving d3 contours. */
export function ContourView(props: { lines: SiteLines; scans: Scan[] }) {
  const { lines, scans } = props;
  const { height, ref, width } = useSize<HTMLDivElement>();
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const { failed, grids } = useWeatherGrids(scans);
  const motion = React.useMemo(() => estimateMotion(grids), [grids]);
  const paths = React.useMemo(
    () => ({ counties: toPath(lines.counties), states: toPath(lines.states) }),
    [lines],
  );

  const [playing, setPlaying] = React.useState(true);
  React.useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false);
    }
  }, []);
  /** Where the loop is, in scans from the first one. */
  const [position, setPosition] = React.useState(0);
  const last = Math.max(0, grids.length - 1);
  const shown = Math.min(position, last);

  React.useEffect(() => {
    if (!playing || last === 0) return;
    let frame = 0;
    let previous = performance.now();
    const advance = (now: number) => {
      const elapsed = now - previous;
      // Thirty redraws a second is smooth enough and halves the work.
      if (elapsed >= 30) {
        previous = now;
        setPosition(
          (current) =>
            (current + Math.min(elapsed, 100) / intervalMilliseconds) %
            (last + holdIntervals),
        );
      }
      frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [last, playing]);

  const scale = Math.min(width, height) / (2 * visibleRadiusKm);

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || width === 0 || height === 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    if (grids.length === 0) return;

    const index = Math.min(Math.floor(shown), Math.max(0, last - 1));
    const before = grids[index];
    const after = grids[index + 1] ?? before;
    blendGrids(before, after, shown - index, motion, blended);

    const originX = width / 2 - gridRadiusKm * scale;
    const originY = height / 2 - gridRadiusKm * scale;
    const cell = before.cellKm * scale;
    const draw = geoPath(
      geoTransform({
        point(x, y) {
          this.stream.point(originX + x * cell, originY + y * cell);
        },
      }),
      context,
    );
    for (const contour of createContours(blended as unknown as number[])) {
      const color = momentStyles.REF.scale(contour.value + 3);
      context.beginPath();
      draw(contour);
      context.globalAlpha = 0.5;
      context.fillStyle = color;
      context.fill();
      context.globalAlpha = 1;
      context.lineWidth = 1.25;
      context.strokeStyle = color;
      context.stroke();
    }
  }, [grids, height, last, motion, scale, shown, width]);

  const speed = motion ? Math.hypot(motion.east, motion.north) : 0;
  const heading = motion
    ? toCompass((Math.atan2(motion.east, motion.north) * 180) / Math.PI)
    : "";
  const hasEcho = grids.some(({ values }) =>
    values.some((value) => value >= thresholds[0]),
  );
  const ready = grids.length === scans.length - failed;
  const timestamp = grids[Math.round(shown)]?.timestamp;

  return (
    <div className="absolute inset-0 grid grid-rows-[1fr_auto]">
      <div className="relative overflow-hidden" ref={ref}>
        <svg aria-hidden className="absolute inset-0 size-full">
          <g
            className="fill-none"
            transform={`translate(${width / 2} ${height / 2}) scale(${scale || 1} ${-(scale || 1)})`}
          >
            <path
              className="stroke-white/15"
              d={paths.counties}
              strokeWidth={0.5}
              vectorEffect="non-scaling-stroke"
            />
            <path
              className="stroke-white/50"
              d={paths.states}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        </svg>
        <canvas
          aria-label="Animated contours of recent radar scans"
          className="absolute inset-0 size-full"
          ref={canvasRef}
          role="img"
          style={{
            maskImage: `radial-gradient(circle ${gridRadiusKm * scale}px, black 85%, transparent)`,
          }}
        />
        <LoadingIndicator
          state={ready ? "done" : grids.length === 0 ? "empty" : "partial"}
        />
        {failed > 0 && failed === scans.length && (
          <p
            className="absolute inset-x-0 inset-bs-1/3 px-6 text-center text-sm"
            role="alert"
          >
            Couldn’t load these scans.
          </p>
        )}
        <p className="absolute inset-s-3 inset-e-28 inset-bs-2 text-xs text-white/70">
          {ready && grids.length > 0 && !hasEcho ? (
            "No rain or snow near this radar in these scans."
          ) : speed >= 5 ? (
            <>
              {`Storms moving ${heading} at about ${Math.round(speed / 5) * 5} km/h `}
              <Explain {...motionExplanation} />
            </>
          ) : null}
        </p>
      </div>
      <div className="flex items-center gap-3 px-3 py-2">
        <Button
          aria-label={playing ? "Pause" : "Play"}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white text-black hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          onClick={() => setPlaying(!playing)}
        >
          {playing ? (
            <PauseIcon aria-hidden className="size-5" />
          ) : (
            <PlayIcon aria-hidden className="size-5" />
          )}
        </Button>
        <PlainSlider
          label="Time"
          max={last}
          min={0}
          onChange={(value) => {
            setPlaying(false);
            setPosition(value);
          }}
          step={0.05}
          value={shown}
          valueText={timestamp ? formatTime(timestamp) : undefined}
        />
        <span className="w-32 shrink-0 text-end text-sm tabular-nums">
          {ready && timestamp
            ? formatTime(timestamp)
            : `${grids.length} of ${scans.length}`}
        </span>
      </div>
    </div>
  );
}
export type ContourView = typeof ContourView;

const blended = new Float32Array(gridSize * gridSize);

/**
 * Loads the lowest tilt of each scan and stops the download there, which
 * takes a small part of each file. Grids are kept, so a new scan costs one.
 */
function useWeatherGrids(scans: Scan[]) {
  const cacheRef = React.useRef(new Map<string, null | WeatherGrid>());
  const [revision, setRevision] = React.useState(0);

  React.useEffect(() => {
    const controller = new AbortController();
    // Newest first, so there is something to look at right away.
    const queue = scans
      .filter(({ key }) => !cacheRef.current.has(key))
      .toReversed();
    const work = async () => {
      for (let scan = queue.shift(); scan; scan = queue.shift()) {
        const { key, timestamp } = scan;
        try {
          const volume = await loadScan(key, {
            signal: controller.signal,
            until: (partial) => partial.tilts("REF")[0]?.complete ?? false,
          });
          cacheRef.current.set(
            key,
            toWeatherGrid(volume, { radiusKm: gridRadiusKm, timestamp }),
          );
        } catch (error) {
          if (controller.signal.aborted) return;
          console.error("Radar scan failed:", error);
          cacheRef.current.set(key, null);
        }
        setRevision((previous) => previous + 1);
      }
    };
    for (let i = 0; i < parallelDownloads; i++) void work();
    return () => controller.abort();
  }, [scans]);

  return React.useMemo(() => {
    const loaded = scans.map(({ key }) => cacheRef.current.get(key));
    return {
      failed: loaded.filter((grid) => grid === null).length,
      grids: loaded.filter((grid) => grid != null),
      revision,
    };
  }, [revision, scans]);
}
