import * as d3 from "d3";
import React from "react";
import type { NexradElevations } from "./radials/[...key]/route";

type Point = { elevation: number; timestamp: number };

type ChartDrawing = {
  elevation: d3.ScaleLinear<number, number>;
  height: number;
  painted: number;
  streamEnded: boolean;
  time: d3.ScaleTime<number, number>;
  width: number;
};

export function NexradElevationChart(props: { radials: NexradElevations }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const drawingRef = React.useRef<ChartDrawing>(undefined);
  const points = React.useMemo(
    () =>
      props.radials.flatMap(({ radialElevation, timestamp }) =>
        radialElevation === null || timestamp === null
          ? []
          : [{ elevation: radialElevation, timestamp }],
      ),
    [props.radials],
  );
  const dataRef = React.useRef({ points });
  const hasPoints = points.length > 0;

  const paint = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      drawingRef.current = undefined;
      return;
    }
    drawingRef.current = paintChart(
      canvas,
      dataRef.current.points,
      true,
      drawingRef.current,
    );
  }, []);

  React.useLayoutEffect(() => {
    paint();
  }, [paint, points]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [hasPoints, paint]);

  if (!hasPoints) return <p>No radials with a recorded time and elevation.</p>;

  const omitted = props.radials.length - points.length;
  return (
    <figure>
      <div className="relative h-80 overflow-hidden rounded-lg border border-border bg-card">
        <canvas
          aria-label={`Scatter plot of ${points.length} radial elevations in degrees over UTC time`}
          className="absolute inset-0 size-full font-mono text-amber-400"
          ref={canvasRef}
          role="img"
        />
      </div>
      {omitted > 0 && (
        <figcaption className="mbs-2 text-xs text-muted-foreground">
          Radials missing a time or elevation: {omitted}
        </figcaption>
      )}
    </figure>
  );
}
export type NexradElevationChart = typeof NexradElevationChart;

function paintChart(
  canvas: HTMLCanvasElement,
  points: Point[],
  previous: ChartDrawing | undefined,
) {
  const context = canvas.getContext("2d");
  const { height, width } = canvas.getBoundingClientRect();
  const left = 64;
  const right = width - 42;
  const top = 16;
  const bottom = height - 50;
  if (!context || right <= left || bottom <= top) return previous;

  const pixelWidth = Math.round(width * window.devicePixelRatio);
  const pixelHeight = Math.round(height * window.devicePixelRatio);

  if (
    previous &&
    previous.width === width &&
    previous.height === height &&
    canvas.width === pixelWidth &&
    canvas.height === pixelHeight &&
    previous.painted <= points.length
  ) {
    const newPoints = points.slice(previous.painted);
    const [start, end] = previous.time.domain().map(Number);
    const [minimum, maximum] = previous.elevation.domain();
    if (
      newPoints.every(
        (point) =>
          point.timestamp >= start &&
          point.timestamp <= end &&
          point.elevation >= minimum &&
          point.elevation <= maximum,
      )
    ) {
      paintPoints(context, previous, newPoints);
      previous.painted = points.length;
      return previous;
    }
  }

  const [start, end] = d3.extent(points, (point) => point.timestamp);
  const [minimum, maximum] = d3.extent(points, (point) => point.elevation);
  if (
    start === undefined ||
    end === undefined ||
    minimum === undefined ||
    maximum === undefined
  )
    return previous;

  const time = d3.scaleUtc(
    [start, end],
    [left, right],
  );
  const elevation = d3.scaleLinear(
    [minimum, maximum],
    [bottom, top],
  );
  elevation.nice(5);

  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);

  const drawing: ChartDrawing = {
    elevation,
    height,
    painted: points.length,
    time,
    width,
  };
  paintAxes(context, drawing);
  paintPoints(context, drawing, points);
  return drawing;
}

function paintAxes(context: CanvasRenderingContext2D, drawing: ChartDrawing) {
  const { elevation, height, time } = drawing;
  const [left, right] = time.range();
  const [bottom, top] = elevation.range();
  const [start, end] = time.domain().map(Number);
  const showMilliseconds = end - start < 5000;
  const timeTickCount = Math.max(
    3,
    Math.floor((right - left) / (showMilliseconds ? 104 : 72)),
  );
  const formatTime = d3.utcFormat(
    showMilliseconds ? "%H:%M:%S.%L" : "%H:%M:%S",
  );
  const formatElevation = elevation.tickFormat(5);
  const style = window.getComputedStyle(context.canvas);
  const labelColor = style.getPropertyValue("--muted-foreground");

  context.font = `11px ${style.fontFamily}`;
  context.fillStyle = labelColor;
  context.strokeStyle = style.getPropertyValue("--border");
  context.beginPath();

  context.textAlign = "right";
  context.textBaseline = "middle";
  for (const tick of elevation.ticks(5)) {
    const y = elevation(tick);
    context.moveTo(left, y);
    context.lineTo(right, y);
    context.fillText(formatElevation(tick), left - 8, y);
  }

  context.textAlign = "center";
  context.textBaseline = "top";
  const timeLabelWidth = context.measureText(formatTime(new Date(start))).width;
  let nextTimeLabelX = left;
  for (const tick of time.ticks(timeTickCount)) {
    const x = time(tick);
    context.moveTo(x, top);
    context.lineTo(x, bottom);
    if (x >= nextTimeLabelX) {
      context.fillText(formatTime(tick), x, bottom + 8);
      nextTimeLabelX = x + timeLabelWidth + 6;
    }
  }
  context.stroke();

  context.strokeStyle = labelColor;
  context.beginPath();
  context.moveTo(left, top);
  context.lineTo(left, bottom);
  context.lineTo(right, bottom);
  context.stroke();

  context.fillStyle = style.getPropertyValue("--foreground");
  context.fillText("Time (UTC)", (left + right) / 2, height - 17);
  context.save();
  context.translate(13, (top + bottom) / 2);
  context.rotate(-Math.PI / 2);
  context.textBaseline = "middle";
  context.fillText("Elevation (°)", 0, 0);
  context.restore();

  context.fillStyle = style.color;
  context.globalAlpha = 0.72;
}

function paintPoints(
  context: CanvasRenderingContext2D,
  drawing: ChartDrawing,
  points: Point[],
) {
  for (const point of points) {
    context.fillRect(
      drawing.time(point.timestamp) - 0.75,
      drawing.elevation(point.elevation) - 0.75,
      1.5,
      1.5,
    );
  }
}
