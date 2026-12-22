import * as d3 from "d3";
import type { MomentChunk, MomentName } from "#/nexrad/records";
import { toValue } from "#/nexrad/volume";

type MomentStyle = {
  description: string;
  digits: number;
  domain: [low: number, high: number];
  label: string;
  /** Hides weaker gates in three dimensions, where they would fog the view. */
  minimum: number;
  scale: (value: number) => string;
  ticks: number[];
  unit: string;
};

function ramp(stops: [value: number, color: string][]) {
  return d3
    .scaleLinear<string>()
    .domain(stops.map(([value]) => value))
    .range(stops.map(([, color]) => color))
    .interpolate(d3.interpolateRgb.gamma(1.6))
    .clamp(true);
}

export const momentStyles: Record<MomentName, MomentStyle> = {
  PHI: {
    description: "How far rain has shifted the two polarizations apart",
    digits: 0,
    domain: [0, 360],
    label: "Phase",
    minimum: 0,
    scale: d3.scaleSequential(d3.interpolateRainbow).domain([0, 360]),
    ticks: [0, 90, 180, 270, 360],
    unit: "°",
  },
  // The order of hues weather radar has always used, on a dark ground.
  REF: {
    description: "How much energy comes back: rain, snow, hail",
    digits: 1,
    domain: [-10, 75],
    label: "Reflectivity",
    minimum: 15,
    scale: ramp([
      [-30, "#16181d"],
      [-10, "#232a38"],
      [5, "#2a4a6b"],
      [15, "#1f7f95"],
      [25, "#28a97a"],
      [35, "#a5d145"],
      [42, "#f7e34b"],
      [50, "#f58d2a"],
      [58, "#e5383b"],
      [66, "#d63bd0"],
      [75, "#ffffff"],
    ]),
    ticks: [0, 15, 30, 45, 60, 75],
    unit: "dBZ",
  },
  RHO: {
    description: "How alike the echoes are: rain near 1, birds and debris low",
    digits: 2,
    domain: [0.3, 1.05],
    label: "Correlation",
    minimum: 0.3,
    scale: ramp([
      [0.2, "#3b1c5a"],
      [0.6, "#b0387f"],
      [0.85, "#f58d5a"],
      [0.95, "#f7e08a"],
      [0.99, "#4f8f8b"],
      [1.05, "#28475f"],
    ]),
    ticks: [0.4, 0.6, 0.8, 1],
    unit: "",
  },
  SW: {
    description: "How mixed the speeds inside each gate are: turbulence",
    digits: 1,
    domain: [0, 14],
    label: "Turbulence",
    minimum: 2,
    scale: ramp([
      [0, "#1d1b26"],
      [4, "#5b3f9e"],
      [8, "#b86bd6"],
      [14, "#ffe3ff"],
    ]),
    ticks: [0, 4, 8, 12],
    unit: "m/s",
  },
  VEL: {
    description: "Motion along the beam: blue toward the radar, orange away",
    digits: 1,
    domain: [-35, 35],
    label: "Velocity",
    minimum: 5,
    scale: ramp([
      [-35, "#c4f0ff"],
      [-18, "#3aa2ef"],
      [-5, "#1c4d80"],
      [0, "#2b2b2f"],
      [5, "#7d3b16"],
      [18, "#ef7f2e"],
      [35, "#ffe2b0"],
    ]),
    ticks: [-30, -15, 0, 15, 30],
    unit: "m/s",
  },
  ZDR: {
    description: "Flat or round: raindrops flatten, hail tumbles near zero",
    digits: 1,
    domain: [-2, 6],
    label: "Drop shape",
    minimum: -2,
    scale: ramp([
      [-4, "#7fb7e8"],
      [-1, "#2f5f8f"],
      [0, "#35353a"],
      [1.5, "#7c5a1c"],
      [3, "#d59a2b"],
      [6, "#fff0b8"],
    ]),
    ticks: [-2, 0, 2, 4, 6],
    unit: "dB",
  },
};

const rangeFoldedColor = d3.rgb("#55486e");

/** The color of each of the 256 codes a gate can hold, as RGBA bytes. */
export function toColorTable(moment: MomentName, layout: MomentChunk) {
  const { scale } = momentStyles[moment];
  const table = new Uint8Array(256 * 4);
  for (let code = 1; code < 256; code++) {
    const value = toValue(layout, code);
    const { b, g, r } =
      value === null ? rangeFoldedColor : d3.rgb(scale(value));
    table.set([r, g, b, 255], code * 4);
  }
  return table;
}
export type toColorTable = typeof toColorTable;

export function formatMoment(moment: MomentName, value: number) {
  const { digits, unit } = momentStyles[moment];
  const number = value.toFixed(digits).replace("-", "−");
  return unit === "°" ? `${number}°` : `${number} ${unit}`.trim();
}
export type formatMoment = typeof formatMoment;
