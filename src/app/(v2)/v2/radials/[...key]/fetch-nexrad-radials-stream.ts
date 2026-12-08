import { ReadableStream } from "node:stream/web";
import Level2Radar from "nexrad-level-2-data";
import { getRadarTimestamp } from "#/get-radar-timestamp";

export type NexradElevations = {
  azimuth: null | number;
  radialElevation: null | number;
  radialIndex: number;
  sweepIndex: number;
  timestamp: null | number;
}[];

export async function fetchNexradRadialsStream({
  fileKey,
  signal,
}: {
  fileKey: string;
  signal?: AbortSignal;
}) {
  const url = new URL(
    fileKey,
    "https://unidata-nexrad-level2.s3.amazonaws.com/",
  );

  const request = new Request(url, { signal });

  const response = await fetch(request);

  const arrayBuffer = await response.arrayBuffer();

  const uInt8Array = new Uint8Array(arrayBuffer);

  const radar = new Level2Radar(uInt8Array);

  const generator = getRadials(radar);

  const stream = ReadableStream.from(generator);

  return stream as ReadableStream<string>;
}

async function* getRadials(radar: Level2Radar) {
  for (const sweepIndex of radar.listElevations()) {
    radar.setElevation(sweepIndex);

    const header = radar.getHeader();

    const entries = header.entries();

    for (const [radialIndex, header] of entries) {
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
