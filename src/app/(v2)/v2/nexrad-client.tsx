"use client";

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
    elevation: import("d3").ScaleLinear<number, number>;
    height: number;
    painted: number;
    time: import("d3").ScaleTime<number, number>;
    width: number;
  };

  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const d3Ref = React.useRef<typeof import("d3")>(undefined);
  const drawingRef = React.useRef<Drawing>(undefined);
  const bufferRef = React.useRef({
    consumed: 0,
    pending: "",
    points: [] as Point[],
  });

  const paint = React.useCallback(() => {
    const canvas = canvasRef.current;
    const d3 = d3Ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !d3) return;

    const { points } = bufferRef.current;
    const { height, width } = canvas.getBoundingClientRect();
    const left = 64;
    const right = width - 42;
    const top = 16;
    const bottom = height - 50;
    if (points.length === 0 || right <= left || bottom <= top) return;

    const previous = drawingRef.current;
    const pixelWidth = Math.round(width * window.devicePixelRatio);
    const pixelHeight = Math.round(height * window.devicePixelRatio);
    const incoming = points.slice(previous?.painted ?? 0);
    const [start, end] = previous?.time.domain().map(Number) ?? [];
    const [minimum, maximum] = previous?.elevation.domain() ?? [];
    const canAppend =
      previous &&
      previous.width === width &&
      previous.height === height &&
      canvas.width === pixelWidth &&
      canvas.height === pixelHeight &&
      incoming.every(
        (point) =>
          point.timestamp >= start &&
          point.timestamp <= end &&
          point.elevation >= minimum &&
          point.elevation <= maximum,
      );

    let drawing = previous;
    if (!canAppend) {
      const [first, last] = d3.extent(points, (point) => point.timestamp);
      const [low, high] = d3.extent(points, (point) => point.elevation);
      if (
        first === undefined ||
        last === undefined ||
        low === undefined ||
        high === undefined
      )
        return;

      const time = d3.scaleUtc(
        [
          d3.utcMinute.floor(new Date(first)),
          d3.utcMinute.ceil(new Date(last + 1)),
        ],
        [left, right],
      );
      const elevation = d3
        .scaleLinear([Math.floor(low), Math.floor(high) + 1], [bottom, top])
        .nice(5);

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
      const style = window.getComputedStyle(canvas);
      context.font = `11px ${style.fontFamily}`;
      context.fillStyle = style.getPropertyValue("--muted-foreground");
      context.strokeStyle = style.getPropertyValue("--border");
      context.beginPath();

      context.textAlign = "right";
      context.textBaseline = "middle";
      const formatElevation = elevation.tickFormat(5);
      for (const tick of elevation.ticks(5)) {
        const y = elevation(tick);
        context.moveTo(left, y);
        context.lineTo(right, y);
        context.fillText(formatElevation(tick), left - 8, y);
      }

      context.textAlign = "center";
      context.textBaseline = "top";
      const formatTime = d3.utcFormat("%H:%M:%S");
      const labelSpacing = context.measureText("00:00:00").width + 6;
      let nextLabelX = left;
      for (const tick of time.ticks(
        Math.max(3, Math.floor((right - left) / labelSpacing)),
      )) {
        const x = time(tick);
        context.moveTo(x, top);
        context.lineTo(x, bottom);
        if (x >= nextLabelX) {
          context.fillText(formatTime(tick), x, bottom + 8);
          nextLabelX = x + labelSpacing;
        }
      }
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

      drawing = { elevation, height, painted: 0, time, width };
    }

    if (!drawing) return;
    for (const point of canAppend ? incoming : points) {
      context.fillRect(
        drawing.time(point.timestamp) - 0.75,
        drawing.elevation(point.elevation) - 0.75,
        1.5,
        1.5,
      );
    }
    drawing.painted = points.length;
    drawingRef.current = drawing;
  }, []);

  React.useLayoutEffect(() => {
    const buffer = bufferRef.current;
    if (props.lines.length < buffer.consumed) {
      buffer.consumed = 0;
      buffer.pending = "";
      buffer.points = [];
      drawingRef.current = undefined;
      canvasRef.current?.getContext("2d")?.reset();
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
    let active = true;
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    void import("d3").then((d3) => {
      if (!active) return;
      d3Ref.current = d3;
      paint();
    });
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [paint]);

  return (
    <figure className="relative h-80 overflow-hidden rounded-lg border border-border bg-card">
      <canvas
        aria-label="Scatter plot of radial elevations in degrees over UTC time"
        className="absolute inset-0 size-full font-mono text-amber-400"
        ref={canvasRef}
        role="img"
      />
    </figure>
  );
}
