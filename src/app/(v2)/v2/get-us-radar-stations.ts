import { cacheLife } from "next/cache";

const usStationId = /^(?:K[A-Z]{3}|P[AH][A-Z]{2}|PGUA|TJUA)$/;

type RadarStationCatalog = {
  features: {
    geometry: {
      coordinates: [longitude: number, latitude: number];
      type: "Point";
    };
    properties: { id: string; name: string; stationType: string };
  }[];
};

export async function getUsRadarStations() {
  "use cache: remote";
  cacheLife("days");

  const response = await fetch(
    "https://api.weather.gov/radar/stations?stationType=WSR-88D",
    {
      headers: {
        "User-Agent": "(https://weather.cafe, support@paulmurray.lol)",
      },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) {
    throw new Error(`Radar station catalog returned ${response.status}`);
  }

  const catalog: RadarStationCatalog = await response.json();
  return catalog.features
    .filter(
      ({ properties }) =>
        properties.stationType === "WSR-88D" && usStationId.test(properties.id),
    )
    .map(({ geometry, properties: { id, name } }) => ({
      coordinates: geometry.coordinates,
      id,
      name,
    }));
}
export type getUsRadarStations = typeof getUsRadarStations;
