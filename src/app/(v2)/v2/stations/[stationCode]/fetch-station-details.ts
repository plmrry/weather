import type { Feature, Point } from "geojson";
import { cacheLife, cacheTag } from "next/cache";
import React from "react";

export const fetchRadarStationDetails = React.cache(
  async function fetchRadarStationDetails({
    stationCode,
  }: {
    stationCode: string;
  }) {
    "use cache: remote";
    cacheLife("weeks");
    cacheTag("radar-station-details");

    const response = await fetch(
      new URL(`/radar/stations/${stationCode}`, `https://api.weather.gov`),
      {
        headers: {
          "User-Agent": "(https://weather.cafe, support@paulmurray.lol)",
        },
        signal: AbortSignal.timeout(8000),
      },
    );
    const feature = (await response.json()) as Feature<
      Point,
      { id: string; name: string; stationType: string }
    >;
    return {
      coordinates: {
        latitude: feature.geometry?.coordinates?.[1] ?? 0,
        longitude: feature.geometry?.coordinates?.[0] ?? 0,
      },
      name: feature.properties?.name?.replace(/,(?<state>\w\w)/, ", $1"),
    };
  },
);
export type fetchRadarStationDetails = typeof fetchRadarStationDetails;

export const fetchRadarStationDetailsNcei = React.cache(
  async function fetchRadarStationDetailsNcei(stationCode: string) {
    "use cache: remote";
    cacheLife("weeks");
    cacheTag("radar-station-details-ncei");

    const url = new URL(
      "/access/homr/services/station/search",
      "https://www.ncei.noaa.gov",
    );

    url.search = new URLSearchParams({
      definitions: "false",
      phrData: "false",
      platform: "NEXRAD",
      qid: `ICAO:${stationCode}`,
    }).toString();

    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });

    const data = (await response.json()) as {
      stationCollection?: {
        stations?: {
          header?: {
            latitude_dec?: string;
            longitude_dec?: string;
            preferredName?: string;
          };
          location?: { elevations?: { elevationFeet?: string }[] };
        }[];
      };
    };

    const stations = data.stationCollection?.stations;

    if ((stations?.length ?? 0) < 1) return null;

    const station = stations?.[0];

    if (!station) return null;

    const latitude = Number(station.header?.latitude_dec?.trim() || undefined);

    const longitude = Number(
      station.header?.longitude_dec?.trim() || undefined,
    );

    const name = station.header?.preferredName?.toLocaleLowerCase();

    return {
      coordinates: [longitude, latitude],
      name: name || null,
    };
  },
);
export type fetchRadarStationDetailsNcei = typeof fetchRadarStationDetailsNcei;
