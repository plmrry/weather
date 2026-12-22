"use client";
import React from "react";
import { toCompass } from "#/nexrad/geometry";
import type { Extent } from "../gate-renderer";
import type { ViewProps } from "./view-props";
import { GateCanvas, useSize } from "../gate-canvas";

const padding = { bottom: 20, left: 28, right: 8 };

/**
 * A wall cut through the storm along one bearing and its opposite, built from
 * every tilt. The gaps are real: the radar doesn't look between its tilts.
 */
export function SliceView(
  props: {
    compact?: boolean;
    fillGaps: boolean;
    reachKm: number;
  } & ViewProps,
) {
  const { compact, fillGaps, onProbe, probe, reachKm } = props;
  const { height, ref, width } = useSize<HTMLDivElement>();
  const topKm = compact ? 12 : 16;
  const plotWidth = Math.max(0, width - padding.left - padding.right);
  const plotHeight = Math.max(0, height - padding.bottom);

  const extent = React.useMemo<Extent>(
    () => ({ bottom: 0, left: -reachKm, right: reachKm, top: topKm }),
    [reachKm, topKm],
  );
  const projection = React.useMemo(
    () => ({ azimuth: probe.azimuth, fillGaps, kind: "slice" as const }),
    [fillGaps, probe.azimuth],
  );

  const toX = (km: number) => ((km + reachKm) / (2 * reachKm)) * plotWidth;
  const toY = (km: number) => (1 - km / topKm) * plotHeight;
  const heights = compact ? [0, 4, 8, 12] : [0, 4, 8, 12, 16];
  const distances = [-1, -0.5, 0, 0.5, 1].map((share) => share * reachKm);
  const opposite = (probe.azimuth + 180) % 360;

  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.type === "pointermove" && event.buttons === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - bounds.left) / bounds.width;
    const km = (Math.min(1, Math.max(0, share)) * 2 - 1) * reachKm;
    onProbe({
      azimuth: probe.azimuth,
      groundKm: Math.max(0, km),
    });
  };

  return (
    <div className="absolute inset-0" ref={ref}>
      <div
        className="absolute inset-bs-0 cursor-crosshair touch-pan-y"
        onPointerDown={pick}
        onPointerMove={pick}
        style={{
          height: plotHeight,
          insetInlineStart: padding.left,
          width: plotWidth,
        }}
      >
        <GateCanvas
          extent={extent}
          height={plotHeight}
          moment={props.moment}
          projection={projection}
          revision={props.revision}
          volume={props.volume}
          width={plotWidth}
        />
      </div>
      <svg
        aria-label={`Vertical slice from ${toCompass(opposite)} to ${toCompass(probe.azimuth)}`}
        className="pointer-events-none absolute inset-0 size-full"
        role="img"
      >
        <g transform={`translate(${padding.left} 0)`}>
          {heights.map((km) => (
            <g key={km} transform={`translate(0 ${toY(km)})`}>
              <line className="stroke-white/15" x2={plotWidth} />
              <text
                className="fill-white/80 stroke-black stroke-2 text-[10px] tabular-nums [paint-order:stroke]"
                dy={km === topKm ? "0.9em" : "0.32em"}
                textAnchor="end"
                x={-6}
              >
                {km}
              </text>
            </g>
          ))}
          {distances.map((km, index) => (
            <text
              className="fill-white/80 stroke-black stroke-2 text-[10px] tabular-nums [paint-order:stroke]"
              key={km}
              textAnchor={
                index === 0 ? "start" : index === 4 ? "end" : "middle"
              }
              x={toX(km)}
              y={plotHeight + 14}
            >
              {km === 0
                ? "radar"
                : `${Math.abs(km)} km ${index === 0 ? toCompass(opposite) : index === 4 ? toCompass(probe.azimuth) : ""}`}
            </text>
          ))}
          <line
            className="stroke-white"
            strokeDasharray="6 4"
            x1={toX(Math.min(probe.groundKm, reachKm))}
            x2={toX(Math.min(probe.groundKm, reachKm))}
            y2={plotHeight}
          />
          <text
            className="fill-white/80 stroke-black stroke-2 text-[10px] [paint-order:stroke]"
            x={6}
            y={12}
          >
            km up
          </text>
        </g>
      </svg>
    </div>
  );
}
export type SliceView = typeof SliceView;
