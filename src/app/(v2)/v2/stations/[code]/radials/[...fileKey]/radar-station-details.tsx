import * as d3 from "d3";
import { getRadarStation } from "./get-radar-station";

export async function RadarStationDetails(props: {
  fallback?: boolean;
  fallbackSiteName?: string;
  stationCode: string;
}) {
  const station = props.fallback
    ? null
    : await getRadarStation(props.stationCode);

  return (
    <dl
      aria-label="Radar station details"
      className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 text-sm sm:grid-cols-[auto_1fr_1fr_auto]"
    >
      <div>
        <dt className="text-xs text-muted-foreground">Station code</dt>
        <dd className="font-mono">{props.stationCode || "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Site name</dt>
        <dd>{station?.name ?? props.fallbackSiteName ?? "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Coordinates</dt>
        <dd className="tabular-nums">
          {station?.coordinates
            ? formatCoordinates(...station.coordinates)
            : "—"}
        </dd>
      </div>
    </dl>
  );
}
export type RadarStationDetails = typeof RadarStationDetails;

function formatCoordinates(latitude: number, longitude: number) {
  const specifier = ".2f";
  const formatNorth = d3.format(specifier, { suffix: "° N" });
  const formatSouth = d3.format(specifier, { suffix: "° S" });
  const formatEast = d3.format(specifier, { suffix: "° E" });
  const formatWest = d3.format(specifier, { suffix: "° W" });
  const latitudeFormatted =
    latitude < 0
      ? formatSouth(Math.abs(latitude))
      : formatNorth(Math.abs(latitude));
  const longitudeFormatted =
    longitude < 0
      ? formatWest(Math.abs(longitude))
      : formatEast(Math.abs(longitude));
  return [latitudeFormatted, longitudeFormatted].join(", ");
}
