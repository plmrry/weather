import { getRadarStation } from "./get-radar-station";

const elevationFormat = new Intl.NumberFormat("en-US");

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
      <div>
        <dt className="text-xs text-muted-foreground">Antenna elevation</dt>
        <dd className="tabular-nums">
          {station?.elevation == null
            ? "—"
            : `${elevationFormat.format(station.elevation)} ft MSL`}
        </dd>
      </div>
    </dl>
  );
}
export type RadarStationDetails = typeof RadarStationDetails;

function formatCoordinates(latitude: number, longitude: number) {
  return `${Math.abs(latitude).toFixed(4)}° ${latitude < 0 ? "S" : "N"}, ${Math.abs(longitude).toFixed(4)}° ${longitude < 0 ? "W" : "E"}`;
}
