import { getRadarTimestamp } from "#/get-radar-timestamp";

export { getRadarTimestamp };

export function getVolumeTimestamp(header: Record<string, unknown>) {
  const timestamp = getRadarTimestamp(
    header.modified_julian_date,
    header.milliseconds,
  );
  if (timestamp === undefined)
    throw new Error("Radar archive is missing a valid timestamp");
  return new Date(timestamp).toISOString();
}
export type getVolumeTimestamp = typeof getVolumeTimestamp;
