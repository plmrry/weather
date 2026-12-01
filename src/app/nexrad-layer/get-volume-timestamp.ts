export function getRadarTimestamp(day: unknown, milliseconds: unknown) {
  if (
    typeof day !== "number" ||
    !Number.isInteger(day) ||
    day < 1 ||
    typeof milliseconds !== "number" ||
    !Number.isInteger(milliseconds) ||
    milliseconds < 0 ||
    milliseconds >= 86_401_000
  ) {
    return undefined;
  }

  return (day - 1) * 86_400_000 + milliseconds;
}
export type getRadarTimestamp = typeof getRadarTimestamp;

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
