"use client";
import React from "react";
import { beamWidthDegrees } from "#/nexrad/geometry";
import { toValue } from "#/nexrad/volume";
import type { ViewProps } from "./view-props";
import { useSize } from "../gate-canvas";
import { toColorTable } from "../moments";

const bearings = ["N", "NE", "E", "SE", "S", "SW", "W", "NW", "N"];
/** Skips the first few kilometres, where the ground itself echoes. */
const nearestKm = 10;
const farthestKm = 230;

/**
 * What you would see from the radar tower with radar eyes: the whole sky,
 * unwrapped, with the strongest echo along every line of sight.
 */
export function HorizonView(props: ViewProps) {
  const { moment, onProbe, probe, revision, volume } = props;
  const { height, ref, width } = useSize<HTMLDivElement>();
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const plotHeight = Math.max(0, height - 20);

  const tilts = volume.tilts(moment);
  const topDegrees = Math.max(
    6,
    (tilts.at(-1)?.elevationDegrees ?? 0) + beamWidthDegrees,
  );
  // Most of the weather is in the lowest few degrees, so give them more room.
  const toY = (degrees: number) =>
    (1 - Math.sqrt(Math.max(0, degrees) / topDegrees)) * plotHeight;

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || width === 0 || plotHeight === 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(plotHeight * ratio);
    context.scale(ratio, ratio);

    const layout = volume.tilts(moment)[0]?.moments[moment];
    if (!layout) return;
    const colors = toColorTable(moment, layout);

    for (const sweep of volume.tilts(moment)) {
      const data = sweep.moments[moment];
      if (!data) continue;
      const first = Math.max(
        0,
        Math.round((nearestKm - data.firstGateKm) / data.gateSizeKm),
      );
      const last = Math.min(
        data.gateCount,
        Math.round((farthestKm - data.firstGateKm) / data.gateSizeKm),
      );
      const top = toY(sweep.elevationDegrees + beamWidthDegrees / 2);
      const bottom = toY(sweep.elevationDegrees - beamWidthDegrees / 2);
      const columnWidth = width / sweep.rowCount;

      for (let row = 0; row < sweep.rowCount; row++) {
        let strongest = 0;
        let strength = -Infinity;
        for (let gate = first; gate < last; gate++) {
          const code = data.codes[row * data.gateCount + gate];
          if (code < 2) continue;
          // Velocity is strong in either direction; correlation when low.
          const value = toValue(data, code) ?? 0;
          const magnitude =
            moment === "VEL"
              ? Math.abs(value)
              : moment === "RHO"
                ? -value
                : value;
          if (magnitude > strength) {
            strength = magnitude;
            strongest = code;
          }
        }
        if (strongest === 0) continue;
        const [red, green, blue] = colors.subarray(strongest * 4);
        context.fillStyle = `rgb(${red} ${green} ${blue})`;
        context.fillRect(
          row * columnWidth,
          top,
          columnWidth + 0.5,
          Math.max(1, bottom - top),
        );
      }
    }
    // toY depends only on the sizes listed here.
  }, [moment, plotHeight, revision, topDegrees, volume, width]);

  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.type === "pointermove" && event.buttons === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - bounds.left) / bounds.width;
    onProbe({
      azimuth: Math.min(0.999, Math.max(0, share)) * 360,
      groundKm: probe.groundKm,
    });
  };

  return (
    <div className="absolute inset-0" ref={ref}>
      <div
        className="absolute inset-0 cursor-ew-resize touch-none"
        onPointerDown={pick}
        onPointerMove={pick}
        style={{ insetBlockEnd: 20 }}
      >
        <canvas aria-hidden className="size-full" ref={canvasRef} />
      </div>
      <svg
        aria-label="The sky around the radar: bearing across, angle above the horizon up"
        className="pointer-events-none absolute inset-0 size-full"
        role="img"
      >
        {[0, 1, 2, 5, 10, 20]
          .filter((degrees) => degrees < topDegrees)
          .map((degrees) => (
            <g key={degrees} transform={`translate(0 ${toY(degrees)})`}>
              <line className="stroke-white/20" x2={width} />
              <text
                className="fill-white/80 stroke-black stroke-2 text-[10px] [paint-order:stroke]"
                x={6}
                y={-4}
              >
                {degrees}° up
              </text>
            </g>
          ))}
        {bearings.map((label, index) => (
          <text
            className="fill-white/80 stroke-black stroke-2 text-[10px] [paint-order:stroke]"
            dx={index === 0 ? 4 : index === bearings.length - 1 ? -4 : 0}
            key={index}
            textAnchor={
              index === 0
                ? "start"
                : index === bearings.length - 1
                  ? "end"
                  : "middle"
            }
            x={(index / (bearings.length - 1)) * width}
            y={plotHeight + 14}
          >
            {label}
          </text>
        ))}
        <line
          className="stroke-white"
          strokeDasharray="6 4"
          x1={(probe.azimuth / 360) * width}
          x2={(probe.azimuth / 360) * width}
          y2={plotHeight}
        />
      </svg>
    </div>
  );
}
export type HorizonView = typeof HorizonView;
