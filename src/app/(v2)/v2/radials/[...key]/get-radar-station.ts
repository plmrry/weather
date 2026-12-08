import { cacheLife } from "next/cache";
import React from "react";

type HomrStation = {
  header?: {
    latitude_dec?: string;
    longitude_dec?: string;
    preferredName?: string;
  };
  location?: { elevations?: { elevationFeet?: string }[] };
};

export const getRadarStation = React.cache(async (stationCode: string) => {
  if (!/^[A-Z0-9]{4}$/.test(stationCode)) return null;

  return fetchRadarStation(stationCode).catch(() => null);
});
export type getRadarStation = typeof getRadarStation;

async function fetchRadarStation(stationCode: string) {
  "use cache";
  cacheLife("weeks");

  const url = new URL(
    "https://www.ncei.noaa.gov/access/homr/services/station/search",
  );
  url.search = new URLSearchParams({
    definitions: "false",
    phrData: "false",
    platform: "NEXRAD",
    qid: `ICAO:${stationCode}`,
  }).toString();

  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) {
    throw new Error(`Radar station lookup failed: ${response.status}`);
  }

  const data: { stationCollection?: { stations?: HomrStation[] } } =
    await response.json();
  const stations = data.stationCollection?.stations;
  if (stations?.length !== 1) return null;

  const [station] = stations;
  const latitude = Number(station.header?.latitude_dec?.trim() || undefined);
  const longitude = Number(station.header?.longitude_dec?.trim() || undefined);
  const elevation = Number(
    station.location?.elevations?.[0]?.elevationFeet?.trim() || undefined,
  );
  const name = station.header?.preferredName
    ?.trim()
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/, [A-Za-z]{2}$/, (region) => region.toUpperCase());

  return {
    coordinates:
      Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
        ? ([latitude, longitude] as const)
        : null,
    elevation:
      Number.isFinite(elevation) && elevation !== -99999 ? elevation : null,
    name: name || null,
  };
}
