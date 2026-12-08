import { ReadableStream } from "node:stream/web";
import type { NextRequest } from "next/server";
import Level2Radar from "nexrad-level-2-data";
import { NextResponse } from "next/server";
import { getRadarTimestamp } from "#/get-radar-timestamp";

export type NexradElevations = {
  azimuth: null | number;
  radialElevation: null | number;
  radialIndex: number;
  sweepIndex: number;
  timestamp: null | number;
}[];

export async function GET(
  request: NextRequest,
  context: RouteContext<"/v2/radials/[...key]">,
) {
  const { key } = await context.params;
  const url = new URL("https://unidata-nexrad-level2.s3.amazonaws.com/");
  url.pathname = `/${key.map((segment) => encodeURIComponent(segment)).join("/")}`;

  try {
    const response = await fetch(url, { signal: request.signal });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Could not fetch the NEXRAD file." },
        { status: response.status === 404 ? 404 : 502 },
      );
    }

    const arrayBuffer = await response.arrayBuffer();

    const uInt8Array = new Uint8Array(arrayBuffer);

    const radar = new Level2Radar(uInt8Array);

    const stream = ReadableStream.from(getRadials(radar)) as any;

    return new NextResponse(stream);

    // return new NextResponse(stream, {
    //   headers: {
    //     "Cache-Control": "no-cache",
    //     // "Content-Type": "application/x-ndjson; charset=utf-8",
    //   },
    // });
  } catch {
    return NextResponse.json(
      { error: "Could not read the NEXRAD file." },
      { status: 502 },
    );
  }
}
export type GET = typeof GET;

function* getRadials(radar: Level2Radar) {
  for (const sweepIndex of radar.listElevations()) {
    radar.setElevation(sweepIndex);

    for (const [radialIndex, header] of radar.getHeader().entries()) {
      const { azimuth, elevation_angle: elevation } = header;
      yield (
        JSON.stringify({
          azimuth: Number.isFinite(azimuth) ? azimuth : null,
          radialElevation: Number.isFinite(elevation) ? elevation : null,
          radialIndex,
          sweepIndex,
          timestamp:
            getRadarTimestamp(header.julian_date, header.mseconds) ?? null,
        }) + "\n"
      );
    }
  }
}
