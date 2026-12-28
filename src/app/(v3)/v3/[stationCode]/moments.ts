import * as d3 from "d3";
import type { MomentChunk, ShownMoment } from "#/nexrad/records";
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

export const momentStyles: Record<ShownMoment, MomentStyle> = {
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
};

const rangeFoldedColor = d3.rgb("#55486e");

/** The color of each of the 256 codes a gate can hold, as RGBA bytes. */
export function toColorTable(moment: ShownMoment, layout: MomentChunk) {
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

export function formatMoment(moment: ShownMoment, value: number) {
  const { digits, unit } = momentStyles[moment];
  const number = value.toFixed(digits).replace("-", "−");
  return `${number} ${unit}`;
}
export type formatMoment = typeof formatMoment;
