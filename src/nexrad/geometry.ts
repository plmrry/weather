import { getBeamHeight } from "#/get-beam-height.ts";

/**
 * Radar beams bend with the atmosphere. The usual shortcut is to draw them
 * straight over an earth that is a third larger than it really is.
 */
export const effectiveEarthRadiusKm = (4 / 3) * 6371;
export const beamWidthDegrees = 0.95;

const radians = Math.PI / 180;

/** Where a gate is, as kilometres along the ground and above the antenna. */
export function locateGate(rangeKm: number, elevationDegrees: number) {
  const elevation = elevationDegrees * radians;
  const heightKm = getBeamHeight(rangeKm, Math.sin(elevation));
  const groundKm =
    effectiveEarthRadiusKm *
    Math.asin(
      (rangeKm * Math.cos(elevation)) / (effectiveEarthRadiusKm + heightKm),
    );
  return { groundKm, heightKm };
}
export type locateGate = typeof locateGate;

/** The distance along the beam to a point on the ground beneath it. */
export function slantRangeKm(groundKm: number, elevationDegrees: number) {
  const angle = groundKm / effectiveEarthRadiusKm;
  return (
    (effectiveEarthRadiusKm * Math.sin(angle)) /
    Math.cos(elevationDegrees * radians + angle)
  );
}
export type slantRangeKm = typeof slantRangeKm;

/** Moves a bearing and distance from a site to latitude and longitude. */
export function destination(
  site: { latitude: number; longitude: number },
  azimuthDegrees: number,
  groundKm: number,
) {
  const angle = groundKm / 6371;
  const bearing = azimuthDegrees * radians;
  const latitude = site.latitude * radians;
  const sine =
    Math.sin(latitude) * Math.cos(angle) +
    Math.cos(latitude) * Math.sin(angle) * Math.cos(bearing);
  const longitude =
    site.longitude * radians +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angle) * Math.cos(latitude),
      Math.cos(angle) - Math.sin(latitude) * sine,
    );
  return {
    latitude: Math.asin(sine) / radians,
    longitude: ((longitude / radians + 540) % 360) - 180,
  };
}
export type destination = typeof destination;

const compassPoints = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW",
];

export function toCompass(azimuthDegrees: number) {
  const wrapped = ((azimuthDegrees % 360) + 360) % 360;
  return compassPoints[Math.round(wrapped / 22.5) % 16];
}
export type toCompass = typeof toCompass;
