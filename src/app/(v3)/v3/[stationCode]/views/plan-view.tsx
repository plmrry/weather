"use client";
import React from "react";
import { pointer, select, zoom, zoomIdentity } from "d3";
import type { Extent } from "../gate-renderer";
import type { ViewProps } from "./view-props";
import { GateCanvas, useSize } from "../gate-canvas";

const ringsKm = [50, 100, 150, 200, 300, 400];
const initialRadiusKm = 130;

/** The usual radar picture, looking straight down, from the raw gates. */
export function PlanView(props: { focused: boolean } & ViewProps) {
  const { elevationNumber, focused, lines, onProbe, probe } = props;
  const { height, ref, width } = useSize<HTMLDivElement>();
  const surfaceRef = React.useRef<SVGSVGElement>(null);
  const baseScale = Math.min(width, height) / 2 / initialRadiusKm;

  // Start on the place a finding points to, when there is one.
  const [transform, setTransform] = React.useState(zoomIdentity);
  const startRef = React.useRef({ focused, probe });
  const onProbeRef = React.useRef(onProbe);
  React.useEffect(() => {
    onProbeRef.current = onProbe;
  }, [onProbe]);

  const zoomRef = React.useRef(zoom<SVGSVGElement, unknown>());
  React.useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface || width === 0 || height === 0) return;
    const behavior = zoomRef.current
      .scaleExtent([0.35, 60])
      .extent([
        [0, 0],
        [width, height],
      ])
      .on("zoom", (event: { transform: typeof zoomIdentity }) => {
        setTransform(event.transform);
      });
    const selection = select(surface);
    selection.call(behavior).on("dblclick.zoom", null);

    const start = startRef.current;
    if (start.focused) {
      start.focused = false;
      const angle = (start.probe.azimuth * Math.PI) / 180;
      const zoomLevel = 4;
      selection.call(
        behavior.transform,
        zoomIdentity
          .translate(width / 2, height / 2)
          .scale(zoomLevel)
          .translate(
            -width / 2 - Math.sin(angle) * start.probe.groundKm * baseScale,
            -height / 2 + Math.cos(angle) * start.probe.groundKm * baseScale,
          ),
      );
    }

    // d3-zoom swallows the click that ends a pan, so this only sees taps.
    selection.on("click.probe", (event: MouseEvent) => {
      const { k, x, y } = surface.__zoom ?? zoomIdentity;
      const [left, top] = pointer(event, surface);
      const east = ((left - x) / k - width / 2) / baseScale;
      const north = -((top - y) / k - height / 2) / baseScale;
      onProbeRef.current({
        azimuth: ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360,
        groundKm: Math.hypot(east, north),
      });
    });
    return () => {
      selection.on(".zoom", null).on(".probe", null);
    };
  }, [baseScale, height, width]);

  const scale = baseScale * transform.k;
  const centerX = transform.applyX(width / 2);
  const centerY = transform.applyY(height / 2);

  const extent = React.useMemo<Extent>(
    () => ({
      bottom: (centerY - height) / (scale || 1),
      left: -centerX / (scale || 1),
      right: (width - centerX) / (scale || 1),
      top: centerY / (scale || 1),
    }),
    [centerX, centerY, height, scale, width],
  );
  const projection = React.useMemo(
    () => ({
      elevationNumber: elevationNumber ?? -1,
      kind: "plan" as const,
    }),
    [elevationNumber],
  );
  const paths = React.useMemo(
    () => ({ counties: toPath(lines.counties), states: toPath(lines.states) }),
    [lines],
  );

  const angle = (probe.azimuth * Math.PI) / 180;
  const direction = { x: Math.sin(angle), y: -Math.cos(angle) };

  return (
    <div className="absolute inset-0 overflow-hidden" ref={ref}>
      <GateCanvas
        extent={extent}
        height={height}
        moment={props.moment}
        projection={projection}
        revision={props.revision}
        volume={props.volume}
        width={width}
      />
      <svg
        aria-label="Radar from above. Drag to move, pinch or scroll to zoom, tap to read a gate."
        className="absolute inset-0 size-full cursor-crosshair touch-none"
        ref={surfaceRef}
        role="img"
      >
        {scale > 0 && (
          <>
            <g
              className="fill-none"
              transform={`translate(${centerX} ${centerY}) scale(${scale} ${-scale})`}
            >
              <path
                className="stroke-white/20"
                d={paths.counties}
                strokeWidth={0.5}
                vectorEffect="non-scaling-stroke"
              />
              <path
                className="stroke-white/60"
                d={paths.states}
                vectorEffect="non-scaling-stroke"
              />
              {ringsKm.map((radius) => (
                <circle
                  className="stroke-white/15"
                  key={radius}
                  r={radius}
                  strokeDasharray="2 4"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
            <g transform={`translate(${centerX} ${centerY})`}>
              <line
                className="stroke-white"
                strokeDasharray="6 4"
                x1={-direction.x * 460 * scale}
                x2={direction.x * 460 * scale}
                y1={-direction.y * 460 * scale}
                y2={direction.y * 460 * scale}
              />
              <circle className="fill-white" r={3} />
              <circle
                className="fill-none stroke-white"
                cx={direction.x * probe.groundKm * scale}
                cy={direction.y * probe.groundKm * scale}
                r={9}
                strokeWidth={2}
              />
              {ringsKm.map((radius) => (
                <text
                  className="fill-white/80 stroke-black stroke-2 text-[10px] tabular-nums [paint-order:stroke]"
                  key={radius}
                  textAnchor="middle"
                  y={-radius * scale - 4}
                >
                  {radius} km
                </text>
              ))}
            </g>
          </>
        )}
      </svg>
    </div>
  );
}
export type PlanView = typeof PlanView;

declare global {
  interface SVGSVGElement {
    __zoom?: typeof zoomIdentity;
  }
}

export function toPath(lines: number[][]) {
  return lines
    .map((line) => {
      let path = `M${line[0]},${line[1]}`;
      for (let i = 2; i < line.length; i += 2) {
        path += `L${line[i]},${line[i + 1]}`;
      }
      return path;
    })
    .join("");
}
export type toPath = typeof toPath;
