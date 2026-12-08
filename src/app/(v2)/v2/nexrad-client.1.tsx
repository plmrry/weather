"use client";

import * as d3 from "d3";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React from "react";

function useReadStream() {
  const [lines, setLines] = React.useState<any[]>([]);
  const readStream = React.useCallback(async (stream: ReadableStream) => {
    if (stream.locked) return;

    const piped = stream.pipeThrough(new TextDecoderStream());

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

function useStream(stream: ReadableStream<any> | undefined) {
  const [chunks, setChunks] = React.useState<any[]>([]);

  const readStream = React.useCallback(
    async (stream: ReadableStream) => {
      if (stream.locked) return;

      const piped = stream.pipeThrough(new TextDecoderStream());

      for await (const chunk of piped) {
        const lines = chunk.split("\n").filter(Boolean);
        for (const line of lines) {
          setChunks((chunks) => [...chunks, JSON.parse(line)]);
        }
      }
    },
    [stream],
  );

  React.useEffect(() => {
    if (stream) void readStream(stream);
  }, [stream, readStream]);

  return chunks;
}

export function NexradListClient(props: { stream: ReadableStream<any> }) {
  const chunks = useStream(props.stream);
  const searchParams = useSearchParams();

  return (
    <>
      {chunks.map((chunk, index) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set("key", chunk.Key);
        const href = `?${params}`;

        return (
          <li className="col-span-full grid grid-cols-subgrid" key={index}>
            <div className="col-span-3">
              <dt>Key</dt>
              <dd>
                <Link
                  href={href}
                  onNavigate={(event) => {
                    event.preventDefault();
                    if (window.location.search !== href) {
                      window.history.pushState(null, "", href);
                    }
                  }}
                  prefetch={false}
                >
                  {chunk.Key}
                </Link>
              </dd>
            </div>
            <div>
              <dt>Size</dt>
              <dd>{chunk.Size}</dd>
            </div>
          </li>
        );
      })}
    </>
  );
}
export type NexradListClient = typeof NexradListClient;

export function NexradFileClient() {
  const key = useSearchParams().get("key");

  const fetchStream = React.useCallback(async () => {
    if (!key) return undefined;
    const url = `/v2/radials/${key}`;
    console.log("url", url);
    const request = await fetch(url);
    if (!request.body) return undefined;
    return request.body;
  }, [key]);

  const { lines, readStream } = useReadStream();

  React.useEffect(() => {
    void fetchStream().then((stream) => {
      if (stream) void readStream(stream);
    });
  }, [fetchStream, key, readStream]);

  return (
    <div className="w-[calc(100dvw-2rem)] max-w-3xl space-y-3">
      <div className="font-mono text-xs wrap-anywhere text-muted-foreground">
        {key}
      </div>
      <ElevationChart lines={lines} />
    </div>
  );
}

function ElevationChart(props: { lines: string[] }) {
  type Point = { elevation: number; timestamp: number };
  type Drawing = {
    elevation: d3.ScaleLinear<number, number>;
    height: number;
    painted: number;
    time: d3.ScaleTime<number, number>;
    width: number;
  };

  const minimumElevation = 0;
  const maximumElevation = 7;
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const timeGridRef = React.useRef<HTMLDivElement>(null);
  const drawingRef = React.useRef<Drawing>(undefined);
  const bufferRef = React.useRef({
    consumed: 0,
    pending: "",
    points: [] as Point[],
  });

  const paint = React.useCallback(() => {
    const canvas = canvasRef.current;
    const timeGrid = timeGridRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !timeGrid) return;

    const { points } = bufferRef.current;
    const { height, width } = canvas.getBoundingClientRect();
    if (points.length === 0 || width <= 0 || height <= 0) return;

    const previous = drawingRef.current;
    const pixelWidth = Math.round(width * window.devicePixelRatio);
    const pixelHeight = Math.round(height * window.devicePixelRatio);
    const incoming = points.slice(previous?.painted ?? 0);
    const [start, end] = previous?.time.domain().map(Number) ?? [];
    const canAppend =
      previous &&
      previous.width === width &&
      previous.height === height &&
      canvas.width === pixelWidth &&
      canvas.height === pixelHeight &&
      incoming.every(
        (point) => point.timestamp >= start && point.timestamp <= end,
      );

    let drawing = previous;
    if (!canAppend) {
      const [first, last] = d3.extent(points, (point) => point.timestamp);
      if (first === undefined || last === undefined) return;

      const time = d3.scaleUtc(
        [
          d3.utcMinute.floor(new Date(first)),
          d3.utcMinute.ceil(new Date(last + 1)),
        ],
        [0, width],
      );
      const elevation = d3.scaleLinear(
        [minimumElevation, maximumElevation],
        [height, 0],
      );

      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      context.setTransform(
        pixelWidth / width,
        0,
        0,
        pixelHeight / height,
        0,
        0,
      );
      context.fillStyle = window.getComputedStyle(canvas).color;
      context.globalAlpha = 0.72;

      const grid = document.createDocumentFragment();
      const formatTime = d3.utcFormat("%H:%M:%S");
      const labelSpacing = 64;
      let nextLabelX = 0;
      for (const tick of time.ticks(
        Math.max(3, Math.floor(width / labelSpacing)),
      )) {
        const x = time(tick);
        const line = document.createElement("div");
        line.className = "absolute inset-y-0 w-px bg-border";
        line.style.insetInlineStart = `${x}px`;
        if (x >= nextLabelX) {
          const label = document.createElement("span");
          label.className =
            "absolute start-0 top-full mt-2 -translate-x-1/2 whitespace-nowrap";
          label.textContent = formatTime(tick);
          line.append(label);
          nextLabelX = x + labelSpacing;
        }
        grid.append(line);
      }
      timeGrid.replaceChildren(grid);

      drawing = { elevation, height, painted: 0, time, width };
    }

    if (!drawing) return;
    for (const point of canAppend ? incoming : points) {
      if (
        point.elevation < minimumElevation ||
        point.elevation > maximumElevation
      )
        continue;
      context.fillRect(
        drawing.time(point.timestamp) - 0.75,
        drawing.elevation(point.elevation) - 0.75,
        1.5,
        1.5,
      );
    }
    drawing.painted = points.length;
    drawingRef.current = drawing;
  }, [maximumElevation, minimumElevation]);

  React.useLayoutEffect(() => {
    const buffer = bufferRef.current;
    if (props.lines.length < buffer.consumed) {
      buffer.consumed = 0;
      buffer.pending = "";
      buffer.points = [];
      drawingRef.current = undefined;
      canvasRef.current?.getContext("2d")?.reset();
      timeGridRef.current?.replaceChildren();
    }

    for (const line of props.lines.slice(buffer.consumed)) {
      if (line.startsWith("{")) buffer.pending = "";
      buffer.pending += line;
      if (!buffer.pending.endsWith("}")) continue;

      const record = buffer.pending;
      buffer.pending = "";
      try {
        const { radialElevation, timestamp } = JSON.parse(record);
        if (Number.isFinite(radialElevation) && Number.isFinite(timestamp)) {
          buffer.points.push({ elevation: radialElevation, timestamp });
        }
      } catch {
        continue;
      }
    }
    buffer.consumed = props.lines.length;
    paint();
  }, [paint, props.lines]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [paint]);

  return (
    <figure className="relative h-80 overflow-hidden rounded-lg border border-border bg-card font-mono text-xs text-muted-foreground">
      <span
        aria-hidden="true"
        className="absolute inset-s-3 inset-bs-1/2 -translate-1/2 -rotate-90 whitespace-nowrap text-foreground"
      >
        Elevation (°)
      </span>
      <div className="absolute inset-s-16 inset-e-10.5 inset-bs-4 inset-be-12.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {Array.from(
            { length: maximumElevation - minimumElevation + 1 },
            (_, index) => minimumElevation + index,
          ).map((elevation) => (
            <div
              className="absolute inset-x-0 h-px bg-border"
              key={elevation}
              style={{
                insetBlockStart: `${((maximumElevation - elevation) / (maximumElevation - minimumElevation)) * 100}%`,
              }}
            >
              <span className="absolute inset-e-full inset-bs-0 me-2 -translate-y-1/2">
                {elevation}°
              </span>
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          ref={timeGridRef}
        />
        <canvas
          aria-label={`Scatter plot of radial elevations from ${minimumElevation} to ${maximumElevation} degrees over UTC time`}
          className="absolute inset-0 size-full text-amber-400"
          ref={canvasRef}
          role="img"
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 inset-bs-full mbs-7 text-center text-foreground"
        >
          Time (UTC)
        </span>
      </div>
    </figure>
  );
}
