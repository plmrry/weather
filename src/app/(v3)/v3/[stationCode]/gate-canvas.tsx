"use client";
import React from "react";
import type { ShownMoment } from "#/nexrad/records";
import type { Volume } from "#/nexrad/volume";
import type { Extent, Projection } from "./gate-renderer";
import { GateRenderer } from "./gate-renderer";

const maxPixelRatio = 2;

/** Raw gates drawn straight from the volume, filling the parent element. */
export function GateCanvas(props: {
  extent: Extent;
  height: number;
  moment: ShownMoment;
  projection: Projection;
  revision: number;
  volume: Volume;
  width: number;
}) {
  const { extent, height, moment, projection, revision, volume, width } = props;
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const rendererRef = React.useRef<GateRenderer | null>(null);
  const [generation, setGeneration] = React.useState(0);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const create = () => {
      try {
        rendererRef.current = new GateRenderer(canvas);
        setGeneration((previous) => previous + 1);
      } catch (error) {
        console.error("Radar renderer failed:", error);
        setFailed(true);
      }
    };
    // Phones drop WebGL contexts in the background; start over when they do.
    const onLost = (event: Event) => {
      event.preventDefault();
      rendererRef.current = null;
    };
    create();
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", create);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", create);
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer || width === 0 || height === 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    renderer.draw({ extent, moment, projection, volume });
  }, [extent, generation, height, moment, projection, revision, volume, width]);

  return (
    <>
      <canvas
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full"
        ref={canvasRef}
      />
      {failed && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm">
          This browser can’t draw raw radar data. It needs WebGL 2.
        </p>
      )}
    </>
  );
}
export type GateCanvas = typeof GateCanvas;

/** Tracks the size of an element in CSS pixels. */
export function useSize<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  const [size, setSize] = React.useState({ height: 0, width: 0 });
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setSize({ height: element.clientHeight, width: element.clientWidth });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}
export type useSize = typeof useSize;
