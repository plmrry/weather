import Level2Radar from "nexrad-level-2-data";
import type { StreamRecord } from "../record";
import { fetchNexradFile } from "../../nexrad-layer/fetch-nexrad-file";
import { fetchNexradList } from "../../nexrad-layer/fetch-nexrad-list";
import {
  getRadarTimestamp,
  getVolumeTimestamp,
} from "../../nexrad-layer/get-volume-timestamp";
import { getBeamHeight } from "../get-beam-height";
import { MIN_REFLECTIVITY_DBZ } from "../record";

export async function* streamRadar(
  signal: AbortSignal,
): AsyncGenerator<StreamRecord> {
  const station = "KOKX";
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  let archive = (await fetchNexradList(station, today))?.at(-1);
  if (!archive) {
    now.setUTCDate(now.getUTCDate() - 1);
    archive = (
      await fetchNexradList(station, now.toISOString().slice(0, 10))
    )?.at(-1);
  }
  if (!archive) throw new Error(`No Level II volume found for ${station}.`);

  signal.throwIfAborted();
  const radar = new Level2Radar(await fetchNexradFile(archive, signal));
  if (radar.isTruncated) throw new Error("The Level II volume is truncated.");

  const timestamp = getVolumeTimestamp(radar.header);
  const startMs = Date.parse(timestamp);
  let endMs: number | undefined;
  const sweeps = radar.listElevations().map((elevation) => {
    radar.setElevation(elevation);
    const reflectivity = radar.getHighresReflectivity();
    const radials = radar.getAzimuth().map((azimuthDegrees, radialIndex) => {
      const header = radar.getHeader(radialIndex);
      const radialMs = getRadarTimestamp(header.julian_date, header.mseconds);
      if (radialMs !== undefined && radialMs >= startMs) {
        endMs = Math.max(endMs ?? radialMs, radialMs);
      }
      const radialReflectivity = reflectivity[radialIndex];
      return {
        azimuthDegrees,
        elevationDegrees: header.elevation_angle,
        gateCount:
          radialReflectivity?.moment_data.filter(
            (dbz) => dbz !== null && dbz >= MIN_REFLECTIVITY_DBZ,
          ).length ?? 0,
        radialIndex,
        reflectivity: radialReflectivity,
      };
    });
    return { elevation, radials };
  });

  let total = 0;
  let hasReflectivity = false;
  let maxRangeKm = 0;
  let maxPlottedHeightKm = 0;
  for (const { elevation, radials } of sweeps) {
    for (const { elevationDegrees, gateCount, reflectivity } of radials) {
      if (!reflectivity?.moment_data.length) continue;
      hasReflectivity = true;
      total += gateCount;
      const farthestGateKm =
        reflectivity.first_gate +
        (reflectivity.moment_data.length - 1) * reflectivity.gate_size;
      maxRangeKm = Math.max(maxRangeKm, farthestGateKm);
      if (elevation >= 1 && elevation <= 8) {
        maxPlottedHeightKm = Math.max(
          maxPlottedHeightKm,
          getBeamHeight(
            farthestGateKm,
            Math.sin((elevationDegrees * Math.PI) / 180),
          ),
        );
      }
    }
  }
  if (!hasReflectivity)
    throw new Error("The Level II volume contains no reflectivity gates.");

  yield {
    archive,
    elevations: sweeps.map(({ elevation, radials }) => ({
      elevation,
      elevationDegrees: radials[0].elevationDegrees,
    })),
    endTimestamp: endMs === undefined ? null : new Date(endMs).toISOString(),
    hasGaps: radar.hasGaps,
    maxPlottedHeightKm: Math.max(1, Math.ceil(maxPlottedHeightKm)),
    maxRangeKm: Math.max(1, Math.ceil(maxRangeKm)),
    station,
    timestamp,
    total,
    type: "volume",
  };

  for (const { elevation, radials } of sweeps) {
    for (const {
      azimuthDegrees,
      elevationDegrees,
      gateCount,
      radialIndex,
      reflectivity,
    } of radials) {
      signal.throwIfAborted();
      const position = {
        azimuthDegrees,
        elevation,
        elevationDegrees,
        radialIndex,
      };
      yield {
        ...position,
        gateCount,
        type: "radial",
      };

      if (!reflectivity) continue;
      for (const [
        gateIndex,
        reflectivityDbz,
      ] of reflectivity.moment_data.entries()) {
        if (
          reflectivityDbz === null ||
          !(reflectivityDbz >= MIN_REFLECTIVITY_DBZ)
        )
          continue;
        yield {
          ...position,
          gateIndex,
          rangeKm:
            Math.round(
              (reflectivity.first_gate + gateIndex * reflectivity.gate_size) *
                1000,
            ) / 1000,
          reflectivityDbz,
          type: "gate",
        };
      }
    }
  }
}
export type streamRadar = typeof streamRadar;
