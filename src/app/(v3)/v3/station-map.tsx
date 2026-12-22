"use client";
import React from "react";
import { Delaunay } from "d3";
import Link from "next/link";
import { useRouter } from "next/navigation";

type MapStation = { id: string; name: string; x: number; y: number };

/**
 * Picks the radar nearest to the pointer, so every spot on the map belongs to
 * one: an invisible Voronoi diagram. A mouse previews by hovering and opens
 * with a click; a finger previews first and opens with a second tap.
 */
export function StationMap(props: {
  borders: string;
  coast: string;
  height: number;
  stations: MapStation[];
  width: number;
}) {
  const { borders, coast, height, stations, width } = props;
  const router = useRouter();
  const [picked, setPicked] = React.useState<MapStation | null>(null);
  const pickedBeforePress = React.useRef<null | string>(null);
  const delaunay = React.useMemo(
    () =>
      Delaunay.from(
        stations,
        ({ x }) => x,
        ({ y }) => y,
      ),
    [stations],
  );

  const findStation = (event: React.MouseEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return stations[
      delaunay.find(
        ((event.clientX - bounds.left) / bounds.width) * width,
        ((event.clientY - bounds.top) / bounds.height) * height,
      )
    ];
  };

  return (
    <div>
      {/* Keyboards and screen readers use the list of radars below the map. */}
      <div
        aria-hidden
        className="relative cursor-pointer touch-pan-y select-none"
        onClick={(event) => {
          const station = findStation(event);
          const isTouch =
            event.nativeEvent instanceof PointerEvent &&
            event.nativeEvent.pointerType === "touch";
          if (isTouch && pickedBeforePress.current !== station.id) return;
          router.push(`/v3/${station.id}`);
        }}
        onPointerDown={(event) => {
          pickedBeforePress.current = picked?.id ?? null;
          setPicked(findStation(event));
        }}
        onPointerMove={(event) => setPicked(findStation(event))}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        <svg
          className="block size-full overflow-visible fill-none"
          viewBox={`0 0 ${width} ${height}`}
        >
          <path
            className="stroke-white/20"
            d={borders}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className="stroke-white/50"
            d={coast}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className="stroke-white/80"
            d={stations.map(({ x, y }) => `M${x},${y}h0`).join("")}
            strokeLinecap="round"
            strokeWidth={5}
            vectorEffect="non-scaling-stroke"
          />
          {picked && (
            <path
              className="stroke-amber-300"
              d={`M${picked.x},${picked.y}h0`}
              strokeLinecap="round"
              strokeWidth={13}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {picked && (
          <span
            className="pointer-events-none absolute rounded-md bg-amber-300 px-2 py-0.5 text-sm font-medium whitespace-nowrap text-black"
            style={{
              insetBlockStart: `${(picked.y / height) * 100}%`,
              insetInlineStart: `${(picked.x / width) * 100}%`,
              // Slides along with the station, so it never leaves the map.
              translate: `${(picked.x / width) * -100}% calc(-100% - 12px)`,
            }}
          >
            {picked.name}
          </span>
        )}
      </div>
      <p className="flex min-h-11 items-center text-sm">
        {picked ? (
          <Link
            className="py-3 underline underline-offset-4"
            href={`/v3/${picked.id}`}
          >
            Open {picked.name}
          </Link>
        ) : (
          <span className="text-white/60">
            Point anywhere to find the nearest radar.
          </span>
        )}
      </p>
    </div>
  );
}
export type StationMap = typeof StationMap;
