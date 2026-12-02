"use client";

import React from "react";
import { getBeamHeight } from "./api/stream/get-beam-height";
import { StreamRecord } from "./api/stream/record";

const CHART_SIZE = 720;
const PROFILE_HEIGHT = 360;
const POINT_OPACITY = 0.8;
const PLOT_CENTER = CHART_SIZE / 2;
const PLOT_RADIUS_FRACTION = 0.45;
const PLOT_RADIUS = CHART_SIZE * PLOT_RADIUS_FRACTION;
const SCAN_TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
  second: "2-digit",
  timeZoneName: "short",
  weekday: "short",
  year: "numeric",
});
const REFLECTIVITY_COLORS = [
  [70, 110, 186],
  [62, 177, 219],
  [68, 205, 147],
  [179, 222, 100],
  [252, 216, 98],
  [247, 145, 64],
  [230, 73, 75],
  [229, 122, 225],
] as const;
const REFLECTIVITY_STYLES = REFLECTIVITY_COLORS.map(
  ([red, green, blue]) => `rgb(${red} ${green} ${blue})`,
);

function SweepChart(props: {
  maxRangeKm: number;
  points: HTMLCanvasElement;
  revision: number;
  rings: HTMLCanvasElement;
}) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const points = props.points;
  const revision = props.revision;
  const rings = props.rings;
  React.useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, CHART_SIZE, CHART_SIZE);
    context.globalAlpha = 0.25;
    context.drawImage(rings, 0, 0);
    context.globalAlpha = POINT_OPACITY;
    context.drawImage(points, 0, 0);
  }, [points, revision, rings]);

  return (
    <figure className="grid min-w-0 gap-1.5">
      <figcaption className="text-sm font-medium">Sweeps 1–8</figcaption>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Gate distance</span>
        <span>{props.maxRangeKm} km</span>
      </div>
      <div
        className="relative aspect-square overflow-hidden rounded bg-slate-950"
        dir="ltr"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 text-[10px] text-slate-400"
        >
          {[0.25, 0.5, 0.75, 1].map((fraction) => {
            const diameter = `${2 * PLOT_RADIUS_FRACTION * fraction * 100}%`;
            return (
              <div
                className="absolute inset-0 m-auto rounded-full border border-slate-700"
                key={fraction}
                style={{ height: diameter, width: diameter }}
              />
            );
          })}
          <div className="absolute inset-x-[5%] inset-bs-1/2 border-bs border-slate-700" />
          <div className="absolute inset-y-[5%] inset-s-1/2 border-s border-slate-700" />
          <span className="absolute inset-s-1/2 inset-bs-0 -translate-x-1/2">
            N
          </span>
          <span className="absolute inset-e-0.5 inset-bs-1/2 -translate-y-1/2">
            E
          </span>
          <span className="absolute inset-s-1/2 inset-be-0 -translate-x-1/2">
            S
          </span>
          <span className="absolute inset-s-0.5 inset-bs-1/2 -translate-y-1/2">
            W
          </span>
        </div>
        <canvas
          aria-label="Radial reflectivity for sweeps 1–8. Larger rings indicate a higher elevation angle."
          className="relative block size-full"
          height={CHART_SIZE}
          ref={canvas}
          role="img"
          width={CHART_SIZE}
        />
      </div>
    </figure>
  );
}

function NorthFacingChart(props: {
  maxHeightKm: number;
  maxRangeKm: number;
  points: HTMLCanvasElement;
  revision: number;
}) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const points = props.points;
  const revision = props.revision;
  React.useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, CHART_SIZE, PROFILE_HEIGHT);
    context.globalAlpha = POINT_OPACITY;
    context.drawImage(points, 0, 0);
  }, [points, revision]);

  return (
    <figure className="grid min-w-0 gap-1.5">
      <figcaption className="text-sm font-medium">
        Looking north · Sweeps 1–8
      </figcaption>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Estimated height above radar</span>
        <span>{props.maxHeightKm} km</span>
      </div>
      <div className="relative overflow-hidden rounded bg-slate-950" dir="ltr">
        <div
          aria-hidden="true"
          className="absolute inset-x-[5%] inset-be-0 border-be border-slate-500"
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 inset-s-1/2 border-s border-slate-700"
        />
        <canvas
          aria-label="Radar profile looking north. West is left, east is right, and height increases upward from the radar at bottom center."
          className="relative block w-full"
          height={PROFILE_HEIGHT}
          ref={canvas}
          role="img"
          width={CHART_SIZE}
        />
        <span
          aria-hidden="true"
          className="absolute inset-s-1/2 inset-be-0 size-2 -translate-x-1/2 rounded-full bg-white"
        />
      </div>
      <div
        className="grid grid-cols-3 px-[5%] text-xs text-muted-foreground"
        dir="ltr"
      >
        <span>{props.maxRangeKm} km W</span>
        <span className="text-center font-medium">Radar · 0 km</span>
        <span className="text-end">{props.maxRangeKm} km E</span>
      </div>
    </figure>
  );
}

async function* readRecords(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  onBytes: (bytes: number) => void,
): AsyncGenerator<StreamRecord> {
  let pending = "";
  const decoded = body
    .pipeThrough(
      new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(chunk, controller) {
          onBytes(chunk.byteLength);
          controller.enqueue(chunk);
        },
      }),
    )
    .pipeThrough(new TextDecoderStream());

  for await (const chunk of decoded) {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop() ?? "";

    for (const line of lines) {
      yield StreamRecord.parse(JSON.parse(line));
    }
  }

  if (pending) throw new Error("Incomplete NDJSON record.");
}

export function StreamDemo() {
  const [completed, setCompleted] = React.useState(0);
  const [receivedRadials, setReceivedRadials] = React.useState(0);
  const [receivedBytes, setReceivedBytes] = React.useState(0);
  const [volume, setVolume] =
    React.useState<Extract<StreamRecord, { type: "volume" }>>();
  const [layers, setLayers] = React.useState<{
    points: HTMLCanvasElement;
    profile: HTMLCanvasElement;
    rings: HTMLCanvasElement;
  }>();
  const [status, setStatus] = React.useState<
    "done" | "error" | "idle" | "loading"
  >("idle");
  const duration = volume?.endTimestamp
    ? Math.round(
        (Date.parse(volume.endTimestamp) - Date.parse(volume.timestamp)) / 1000,
      )
    : undefined;

  async function fetchStream() {
    setCompleted(0);
    setReceivedRadials(0);
    setReceivedBytes(0);
    setVolume(undefined);
    setLayers(undefined);
    setStatus("loading");
    let bytesReceived = 0;
    let lastBytesUpdate = -Infinity;

    function countBytes(bytes: number) {
      bytesReceived += bytes;
      const now = performance.now();
      if (now - lastBytesUpdate >= 125) {
        lastBytesUpdate = now;
        setReceivedBytes(bytesReceived);
      }
    }

    try {
      const response = await fetch("/api/stream");
      if (!response.ok || !response.body) {
        throw new Error("Missing stream response.");
      }

      let total: number | undefined;
      let count = 0;
      let radials = 0;
      let lastUpdate = -Infinity;
      function publishProgress(force = false) {
        const now = performance.now();
        if (force || now - lastUpdate >= 125) {
          lastUpdate = now;
          setCompleted(count);
          setReceivedRadials(radials);
        }
      }
      let maxRangeKm = 1;
      let maxHeightKm = 1;
      let lastAzimuth: number | undefined;
      let lastTilt: number | undefined;
      let tiltSine = 0;
      let tiltCosine = 1;
      let direction: [number, number] = [0, -1];
      const points = document.createElement("canvas");
      const profile = document.createElement("canvas");
      const rings = document.createElement("canvas");
      points.width = points.height = CHART_SIZE;
      profile.width = CHART_SIZE;
      profile.height = PROFILE_HEIGHT;
      rings.width = rings.height = CHART_SIZE;
      const pointContext = points.getContext("2d");
      const profileContext = profile.getContext("2d");
      const ringContext = rings.getContext("2d");
      if (!pointContext || !profileContext || !ringContext)
        throw new Error("Could not draw the radar chart.");
      const profilePeaks = new Float32Array(CHART_SIZE * PROFILE_HEIGHT).fill(
        -Infinity,
      );

      for await (const record of readRecords(response.body, countBytes)) {
        if (record.type === "volume") {
          if (total !== undefined) throw new Error("Duplicate radar volume.");
          total = record.total;
          maxRangeKm = record.maxRangeKm;
          maxHeightKm = record.maxPlottedHeightKm;
          setVolume(record);
          setLayers({ points, profile, rings });
          continue;
        }

        if (total === undefined) throw new Error("Missing radar volume.");
        if (record.type === "radial") {
          radials += 1;
          publishProgress();
          continue;
        }

        count += 1;
        if (count > total)
          throw new Error("Unexpected extra reflectivity gate.");

        const dbz = record.reflectivityDbz;
        if (record.elevation >= 1 && record.elevation <= 8 && dbz !== null) {
          if (lastAzimuth !== record.azimuthDegrees) {
            lastAzimuth = record.azimuthDegrees;
            const angle = (lastAzimuth * Math.PI) / 180;
            direction = [Math.sin(angle), -Math.cos(angle)];
          }
          const radius =
            Math.max(0, Math.min(1, record.rangeKm / maxRangeKm)) * PLOT_RADIUS;
          const x = Math.round(PLOT_CENTER + direction[0] * radius);
          const y = Math.round(PLOT_CENTER + direction[1] * radius);
          const colorIndex = Math.max(
            0,
            Math.min(
              REFLECTIVITY_STYLES.length - 1,
              Math.floor((dbz + 20) / 10),
            ),
          );
          const color = REFLECTIVITY_STYLES[colorIndex];
          const tiltRadius = 2 + Math.max(0, record.elevationDegrees) * 4;
          ringContext.strokeStyle = color;
          ringContext.beginPath();
          ringContext.arc(x + 0.5, y + 0.5, tiltRadius, 0, Math.PI * 2);
          ringContext.stroke();
          pointContext.fillStyle = color;
          pointContext.fillRect(x, y, 1, 1);

          if (lastTilt !== record.elevationDegrees) {
            lastTilt = record.elevationDegrees;
            const angle = (lastTilt * Math.PI) / 180;
            tiltSine = Math.sin(angle);
            tiltCosine = Math.cos(angle);
          }
          const eastOffset = direction[0] * radius * tiltCosine;
          const heightKm = getBeamHeight(Math.max(0, record.rangeKm), tiltSine);
          const height = Math.max(0, Math.min(1, heightKm / maxHeightKm));
          const profileX = Math.round(PLOT_CENTER + eastOffset);
          const profileY =
            PROFILE_HEIGHT - 1 - Math.round(height * (PROFILE_HEIGHT - 1));
          const profilePixel = profileY * CHART_SIZE + profileX;
          if (dbz > profilePeaks[profilePixel]) {
            profilePeaks[profilePixel] = dbz;
            profileContext.fillStyle = color;
            profileContext.fillRect(profileX, profileY, 1, 1);
          }
        }

        publishProgress(count === 1);
      }

      if (count !== total) throw new Error("Incomplete radar volume.");
      console.info("Radar stream complete", { gates: count, radials });
      publishProgress(true);
      setStatus("done");
    } catch {
      setStatus("error");
    } finally {
      setReceivedBytes(bytesReceived);
    }
  }

  return (
    <section
      aria-label="JSON stream demo"
      className="grid justify-items-start gap-2"
    >
      <button
        className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
        disabled={status === "loading"}
        onClick={fetchStream}
        type="button"
      >
        fetch stream
      </button>
      {status !== "idle" && (
        <>
          <progress
            aria-label="Stream progress"
            className="w-full max-w-xs"
            max={volume?.total}
            value={volume ? completed : undefined}
          />
          <p className="text-sm" role="status">
            {status === "error" && "The stream failed. You can try again."}
            {status === "loading" &&
              !volume &&
              "Fetching and decoding the KOKX radar volume…"}
            {status === "loading" &&
              volume &&
              `${completed.toLocaleString()} of ${volume.total.toLocaleString()} reflectivity gates received`}
            {status === "done" &&
              `Received all ${completed.toLocaleString()} reflectivity gates.`}
          </p>
          <p className="text-sm">
            {receivedRadials.toLocaleString()}{" "}
            {receivedRadials === 1 ? "radial" : "radials"} received ·{" "}
            {(receivedBytes / 1_000_000).toLocaleString("en-US", {
              maximumFractionDigits: 2,
              minimumFractionDigits: 2,
            })}{" "}
            MB received
          </p>
          {volume && (
            <div className="grid gap-1 text-xs">
              <p>
                KOKX · Scan started{" "}
                <time dateTime={volume.timestamp}>
                  {SCAN_TIME_FORMAT.format(new Date(volume.timestamp))}
                </time>
              </p>
              <p>
                Scan ended{" "}
                {volume.endTimestamp ? (
                  <time dateTime={volume.endTimestamp}>
                    {SCAN_TIME_FORMAT.format(new Date(volume.endTimestamp))}
                  </time>
                ) : (
                  "unavailable"
                )}
              </p>
              <p>
                Duration{" "}
                {duration === undefined
                  ? "unavailable"
                  : `${Math.floor(duration / 60)} min ${duration % 60} sec`}
              </p>
            </div>
          )}
          {volume && layers && (
            <div className="grid w-full gap-5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>Reflectivity (dBZ)</span>
                {REFLECTIVITY_COLORS.map(([red, green, blue], index) => (
                  <span
                    className="rounded px-1.5 py-0.5 text-slate-950"
                    key={red}
                    style={{ backgroundColor: `rgb(${red} ${green} ${blue})` }}
                  >
                    {index === 0
                      ? "<−10"
                      : index === REFLECTIVITY_COLORS.length - 1
                        ? "50+"
                        : index * 10 - 20}
                  </span>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Larger rings indicate a higher elevation angle.
              </p>
              <SweepChart
                maxRangeKm={volume.maxRangeKm}
                points={layers.points}
                revision={completed}
                rings={layers.rings}
              />
              <NorthFacingChart
                maxHeightKm={volume.maxPlottedHeightKm}
                maxRangeKm={volume.maxRangeKm}
                points={layers.profile}
                revision={completed}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
export type StreamDemo = typeof StreamDemo;
