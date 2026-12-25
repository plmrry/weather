import * as d3 from "d3";
import NexradLevel2Data from "nexrad-level-2-data";
import { cacheLife, cacheTag } from "next/cache";
import { getWritable } from "workflow";
import { fetchNexradFile } from "#/app/(v2)/v2/stream/[...key]/fetch-nexrad-file";

export async function radialsWorkflow({ fileKey }: { fileKey: string }) {
  "use workflow";

  try {
    await writeLog(`Starting radials workflow for fileKey: ${fileKey}`);

    const match = fileKey.match(
      /(?<year>\d{4})\/(?<month>\d{2})\/(?<day>\d{2})\/(?<stationCode>\w{4})\//,
    );

    const groups = match?.groups ?? {};

    const stationCode = groups.stationCode;

    await processNexradFileStep({ fileKey, stationCode });

    return {
      fileKey,
    };
  } finally {
    await finalizeStream({ namespace: "logs" });
    await finalizeStream({ namespace: "radar" });
    await finalizeStream({ namespace: "radar:elevation" });
    await finalizeStream({ namespace: "radar:elevation:radial" });
    await finalizeStream({ namespace: "radar:elevation:radial:gate" });
  }
}

async function fetchNexradFileCached({ fileKey }: { fileKey: string }) {
  "use cache: remote";
  cacheLife("max");
  cacheTag(`nexrad-file-${fileKey}`);

  const response = await fetchNexradFile({
    fileKey: fileKey ?? "",
  });

  const arrayBuffer = await response.arrayBuffer();

  const typedArray = new Uint8Array(arrayBuffer);

  return typedArray;
}

/**
 * Fetches the file itself instead of taking it as an argument. Workflows stores
 * everything passed between steps, and a radar file is several megabytes.
 */
async function processNexradFileStep({
  fileKey,
  stationCode,
}: {
  fileKey: string;
  stationCode: string;
}) {
  "use step";

  const array = await fetchNexradFileCached({ fileKey });

  await writeLog(`Fetched Nexrad file for fileKey: ${fileKey}`);

  await writeLog(
    `[${stationCode}] Processing Nexrad file of size: ${array.length}`,
  );

  const radarData = new NexradLevel2Data(array);

  const radarHeader = radarData.header;

  const elevations = radarData.listElevations();

  await writeToStream({
    data: {
      elevations,
      icao: radarHeader.ICAO,
      milliseconds: radarHeader.milliseconds,
      modified_julian_date: radarHeader.modified_julian_date,
    },
    namespace: "radar",
  });

  await writeLog(`[${stationCode}] Reading elevation data.`);

  for (const elevation of elevations) {
    radarData.setElevation(elevation);

    const numRadials = radarData.getScans();

    await writeToStream({
      data: {
        elevation,
        numRadials,
      },
      namespace: "radar:elevation",
    });

    const radialValues: {
      azimuth: number;
      elevation: number;
      radialHeader: any;
      radialNumber: number;
    }[] = [];

    await writeLog(
      `[Station:${stationCode}] [Elevation: ${elevation}] Reading radial data.`,
    );

    for (const radialNumber of d3.range(numRadials)) {
      const radialHeader = radarData.getHeader(radialNumber);

      const azimuth = radarData.getAzimuth(radialNumber);

      radialValues.push({
        azimuth,
        elevation,
        radialHeader,
        radialNumber,
      });

      const highResData = radarData.getHighresReflectivity(radialNumber);

      const momentData = highResData.moment_data;

      const gateValues: {
        elevation: number;
        gateIndex: number;
        radialNumber: number;
      }[] = [];

      await writeLog(
        `[Station:${stationCode}] [Elevation: ${elevation}] [Radial: ${radialNumber}] Reading gate values.`,
      );

      for (const [gateIndex, _value] of momentData.entries()) {
        gateValues.push({ elevation, gateIndex, radialNumber });
      }

      await writeLog(
        `[Station:${stationCode}] [Elevation: ${elevation}] [Radial: ${radialNumber}] Finished reading gate values..`,
      );
    }

    await writeLog(
      `[Station:${stationCode}] [Elevation: ${elevation}] Finished reading radial values..`,
    );
  }

  await writeLog(
    `[${stationCode}] Finished reading elevation values for all elevations.`,
  );

  return { success: true };
}

async function writeLog(message: string) {
  "use step";

  return writeToStream({
    data: message,
    namespace: "logs",
  });
}

async function writeToStream({
  data,
  namespace,
}: {
  data?: any;
  namespace: string;
}) {
  "use step";

  const timeNow = performance.now();
  const timeOrigin = performance.timeOrigin;

  const writable = getWritable<string>({ namespace });
  const writer = writable.getWriter();
  try {
    return await writer.write(
      JSON.stringify({ data, namespace, timeNow, timeOrigin }),
    );
  } finally {
    writer.releaseLock();
  }
}

async function finalizeStream({ namespace }: { namespace: string }) {
  "use step";

  await getWritable({ namespace }).close();
}
