"use client";
import React from "react";
import { locateGate } from "#/nexrad/geometry";
import type { Extent } from "../gate-renderer";
import type { ViewProps } from "./view-props";
import { GateCanvas, useSize } from "../gate-canvas";

const reachKm = 230;
const bearings = ["N", "NE", "E", "SE", "S", "SW", "W", "NW", "N"];

/**
 * The sweep as the radar wrote it down: one column for each radial, one row
 * for each gate, with no map projection at all.
 */
export function UnrolledView(props: ViewProps) {
  const { elevationNumber, onProbe, probe, volume } = props;
  const { height, ref, width } = useSize<HTMLDivElement>();
  const plotHeight = Math.max(0, height - 20);
  const extent = React.useMemo<Extent>(
    () => ({ bottom: 0, left: 0, right: 359.999, top: reachKm }),
    [],
  );
  const projection = React.useMemo(
    () => ({
      elevationNumber: elevationNumber ?? -1,
      kind: "unrolled" as const,
    }),
    [elevationNumber],
  );
  const tilt = volume.sweeps.get(elevationNumber ?? -1)?.elevationDegrees ?? 0;

  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.type === "pointermove" && event.buttons === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const across = (event.clientX - bounds.left) / bounds.width;
    const up = 1 - (event.clientY - bounds.top) / bounds.height;
    const rangeKm = Math.min(1, Math.max(0, up)) * reachKm;
    onProbe({
      azimuth: Math.min(0.999, Math.max(0, across)) * 360,
      groundKm: locateGate(rangeKm, tilt).groundKm,
    });
  };

  return (
    <div className="absolute inset-0" ref={ref}>
      <div
        className="absolute inset-0 cursor-crosshair touch-none"
        onPointerDown={pick}
        onPointerMove={pick}
        style={{ insetBlockEnd: 20 }}
      >
        <GateCanvas
          extent={extent}
          height={plotHeight}
          moment={props.moment}
          projection={projection}
          revision={props.revision}
          volume={volume}
          width={width}
        />
      </div>
      <svg
        aria-label="One sweep unrolled: bearing across, distance up"
        className="pointer-events-none absolute inset-0 size-full"
        role="img"
      >
        {[50, 100, 150, 200].map((km) => (
          <g
            key={km}
            transform={`translate(0 ${(1 - km / reachKm) * plotHeight})`}
          >
            <line className="stroke-white/15" x2={width} />
            <text
              className="fill-white/80 stroke-black stroke-2 text-[10px] [paint-order:stroke]"
              x={6}
              y={-4}
            >
              {km} km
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
        <circle
          className="fill-none stroke-white"
          cx={(probe.azimuth / 360) * width}
          cy={(1 - probe.groundKm / reachKm) * plotHeight}
          r={9}
          strokeWidth={2}
        />
      </svg>
    </div>
  );
}
export type UnrolledView = typeof UnrolledView;
