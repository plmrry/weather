import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import type { NexradElevations } from "#/app/(v2)/v2/stream/[...key]/fetch-nexrad-radials-stream";
import { fetchNexradRadialsStream } from "#/app/(v2)/v2/stream/[...key]/fetch-nexrad-radials-stream";

export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/v2/stream/[...key]">,
) {
  const { key } = await params;

  const fileKey = key.join("/");

  const {
    antennaHeightKm,
    eastWestDistanceDomain,
    maxBeamHeightKm,
    maxDistanceKm,
    northSouthDistanceDomain,
    stream,
    timeDomain,
  } = await fetchNexradRadialsStream({
    fileKey,
    signal: request.signal,
  });

  const headers = new Headers({
    "Cache-Control": "no-cache",
    "Content-Type": "application/x-ndjson; charset=utf-8",
    "X-Radar-Antenna-Height-Km": String(antennaHeightKm),
  });
  if (eastWestDistanceDomain[0] < eastWestDistanceDomain[1]) {
    headers.set(
      "X-Radar-East-West-Distance-Domain",
      eastWestDistanceDomain.join(","),
    );
  }
  if (maxBeamHeightKm > 0) {
    headers.set("X-Radar-Max-Beam-Height-Km", String(maxBeamHeightKm));
  }
  if (maxDistanceKm > 0) {
    headers.set("X-Radar-Max-Distance-Km", String(maxDistanceKm));
  }
  if (northSouthDistanceDomain[0] < northSouthDistanceDomain[1]) {
    headers.set(
      "X-Radar-North-South-Distance-Domain",
      northSouthDistanceDomain.join(","),
    );
  }
  if (timeDomain) headers.set("X-Radar-Time-Domain", timeDomain.join(","));

  const body = stream
    .pipeThrough(
      new TransformStream<NexradElevations[number], string>({
        transform(gate, controller) {
          controller.enqueue(JSON.stringify(gate) + "\n");
        },
      }),
      { signal: request.signal },
    )
    .pipeThrough(new TextEncoderStream());

  return new NextResponse(body, { headers });
}
export type GET = typeof GET;
