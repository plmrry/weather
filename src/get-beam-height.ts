const EFFECTIVE_EARTH_RADIUS_KM = (4 / 3) * 6371;

export function getBeamHeight(rangeKm: number, tiltSine: number) {
  return (
    Math.sqrt(
      EFFECTIVE_EARTH_RADIUS_KM ** 2 +
        rangeKm ** 2 +
        2 * EFFECTIVE_EARTH_RADIUS_KM * rangeKm * tiltSine,
    ) - EFFECTIVE_EARTH_RADIUS_KM
  );
}
export type getBeamHeight = typeof getBeamHeight;
