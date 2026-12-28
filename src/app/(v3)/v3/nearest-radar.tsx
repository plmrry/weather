"use client";
import React from "react";
import { geoDistance } from "d3";
import Link from "next/link";

type Station = {
  coordinates: [longitude: number, latitude: number];
  id: string;
  name: string;
};

const earthRadiusKm = 6371;

/**
 * The browser's own location button. It asks for permission by itself, and
 * with `autolocate` it answers without a tap once permission is granted.
 * Browsers without `<geolocation>`, such as Safari, show the button inside it.
 */
export function NearestRadar(props: { stations: Station[] }) {
  const { stations } = props;

  const [messageText, setMessageText] = React.useState<string>("Loading…");

  const [nearest, setNearest] = React.useState<{
    distanceKm: number;
    station: Station;
  } | null>(null);

  const setMessage = React.useCallback(
    (position: GeolocationPosition | null) => {
      if (position) {
        const { latitude, longitude } = position.coords;
        const found = findNearest(stations, [longitude, latitude]);
        if (found) {
          setNearest(found);
          setMessageText(
            `Nearest station: ${found.station.id}: ${found.station.name}, ${found.distanceKm.toFixed(0)} km away.`,
          );
        } else {
          setMessageText("No nearest station found.");
        }
      } else {
        setMessageText(
          "No geolocation position found. Try one on the map below.",
        );
      }
    },
    [],
  );

  const connect = React.useCallback((element: HTMLGeolocationElement) => {
    const onLocation = () => setMessage(element.position);
    element.addEventListener("location", onLocation);
    // Position might already be available, so trigger the callback immediately if it is.
    setMessage(element.position ?? null);
    return () => {
      element.removeEventListener("location", onLocation);
    };
  }, []);

  const href = nearest ? `/v3/${nearest.station.id}` : "";

  return (
    <div className="mx-auto grid place-items-center gap-y-6">
      <geolocation
        accuracymode="approximate"
        autolocate=""
        className="rounded-full bg-white px-4 py-2 text-base text-black"
        ref={connect}
      />
      <p className="text-sm" role="status">
        <Link
          className="decoration-amber-500 not-inert:underline not-inert:underline-offset-4"
          href={href}
          inert={nearest ? false : true}
        >
          {messageText}
        </Link>
      </p>
    </div>
  );
}
export type NearestRadar = typeof NearestRadar;

function findNearest(stations: Station[], place: [number, number]) {
  let nearest: { distanceKm: number; station: Station } | null = null;
  for (const station of stations) {
    const distanceKm = geoDistance(station.coordinates, place) * earthRadiusKm;
    if (!nearest || distanceKm < nearest.distanceKm) {
      nearest = { distanceKm, station };
    }
  }
  return nearest;
}
