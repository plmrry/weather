"use client";
import React from "react";
import { Button } from "@base-ui/react/button";
import { geoDistance } from "d3";
import Link from "next/link";
import { useRouter } from "next/navigation";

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
  const router = useRouter();
  const [message, setMessage] = React.useState<null | string>(null);
  const [nearest, setNearest] = React.useState<{
    distanceKm: number;
    station: Station;
  } | null>(null);

  const [isLocating, setIsLocating] = React.useState(false);

  const showNearest = React.useCallback(
    (position: GeolocationPosition | null, shouldOpen: boolean) => {
      if (!position) {
        setMessage("Couldn’t find your location. Pick a radar below.");
        return;
      }
      const { latitude, longitude } = position.coords;
      const found = findNearest(stations, [longitude, latitude]);
      if (!found) return;
      setMessage(null);
      setNearest(found);
      if (shouldOpen) router.push(`/v3/${found.station.id}`);
    },
    [router, stations],
  );

  const connect = React.useCallback(
    (element: HTMLGeolocationElement | null) => {
      if (!element) return;
      let tapped = false;
      const onClick = () => {
        tapped = true;
      };
      const onLocation = () => showNearest(element.position, tapped);
      element.addEventListener("click", onClick);
      element.addEventListener("location", onLocation);
      // With `autolocate` the answer can arrive before React does.
      if (element.position) onLocation();
      return () => {
        element.removeEventListener("click", onClick);
        element.removeEventListener("location", onLocation);
      };
    },
    [showNearest],
  );

  const locate = () => {
    const finish = (position: GeolocationPosition | null) => {
      setIsLocating(false);
      showNearest(position, true);
    };
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(finish, () => finish(null), {
      maximumAge: 5 * 60_000,
      timeout: 15_000,
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <geolocation
        accuracymode="approximate"
        autolocate=""
        className="inline-block rounded-full bg-white px-4 py-2 text-base text-black"
        ref={connect}
      >
        {/* Negative margins make the whole pill tappable. */}
        <Button
          className="-mx-4 -my-2 block min-h-11 cursor-pointer rounded-full px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white data-disabled:cursor-default"
          disabled={isLocating}
          focusableWhenDisabled
          onClick={locate}
        >
          {isLocating ? "Finding you…" : "Use my location"}
        </Button>
      </geolocation>
      <p className="text-sm" role="status">
        {message ??
          (nearest && (
            <Link
              className="underline underline-offset-4"
              href={`/v3/${nearest.station.id}`}
            >
              {nearest.station.name} is nearest,{" "}
              {Math.round(nearest.distanceKm)} km away
            </Link>
          ))}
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
