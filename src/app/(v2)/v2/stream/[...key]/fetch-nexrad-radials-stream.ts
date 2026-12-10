import streamWeb from "node:stream/web";
import { extent, randomLcg } from "d3";
import Level2Radar from "nexrad-level-2-data";
import { getBeamHeight } from "#/get-beam-height";
import { getRadarTimestamp } from "#/get-radar-timestamp";
import { gateDistanceLimitKm } from "./gate-distance-limit";
import { radialSampleRate } from "./radial-sample-rate";
import { reflectivityDomain } from "./reflectivity-domain";

const sampleSeed = 42;

export type NexradElevations = {
  azimuth: null | number;
  distanceKm: number;
  gateIndex: number;
  radialElevation: null | number;
  radialIndex: number;
  reflectivity: number;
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

  const timestamps: number[] = [];
  const eastWestDistanceDomain: [number, number] = [0, 0];
  const northSouthDistanceDomain: [number, number] = [0, 0];
  let antennaHeightKm: number | undefined;
  let maxHeightAboveAntennaKm = -Infinity;
  let maxDistanceKm = 0;
  for (const sweepIndex of radar.listElevations()) {
    radar.setElevation(sweepIndex);
    const reflectivities = radar.getHighresReflectivity();
    for (const [radialIndex, header] of radar.getHeader().entries()) {
      const timestamp = getRadarTimestamp(header.julian_date, header.mseconds);
      if (timestamp !== undefined) timestamps.push(timestamp);

      const { volume } = header;
      const feedhornHeight =
        volume && "feedhorn_height" in volume
          ? volume.feedhorn_height
          : undefined;
      if (
        antennaHeightKm === undefined &&
        typeof feedhornHeight === "number" &&
        Number.isFinite(feedhornHeight) &&
        feedhornHeight >= 0 &&
        feedhornHeight <= 1000
      ) {
        antennaHeightKm = feedhornHeight / 1000;
      }

      const radial = reflectivities[radialIndex];
      if (!radial?.moment_data.length) continue;

      const {
        first_gate: firstGateKm,
        gate_size: gateSizeKm,
        moment_data: gates,
      } = radial;
      const tiltRadians = (header.elevation_angle * Math.PI) / 180;
      const elevationCosine = Math.cos(tiltRadians);
      const distanceAt = (gateIndex: number) =>
        gateDistanceKm(firstGateKm, gateSizeKm, gateIndex, elevationCosine);
      const lastInRangeIndex = gates.findLastIndex((_, gateIndex) =>
        isGateDistanceInRange(distanceAt(gateIndex)),
      );
      if (lastInRangeIndex === -1) continue;

      const distanceKm = distanceAt(lastInRangeIndex);
      maxDistanceKm = Math.max(maxDistanceKm, distanceKm);
      if (!Number.isFinite(header.azimuth)) continue;

      const azimuthRadians = (header.azimuth * Math.PI) / 180;
      const eastWestDistanceKm = distanceKm * Math.sin(azimuthRadians);
      const northSouthDistanceKm = distanceKm * Math.cos(azimuthRadians);
      eastWestDistanceDomain[0] = Math.min(
        eastWestDistanceDomain[0],
        eastWestDistanceKm,
      );
      eastWestDistanceDomain[1] = Math.max(
        eastWestDistanceDomain[1],
        eastWestDistanceKm,
      );
      northSouthDistanceDomain[0] = Math.min(
        northSouthDistanceDomain[0],
        northSouthDistanceKm,
      );
      northSouthDistanceDomain[1] = Math.max(
        northSouthDistanceDomain[1],
        northSouthDistanceKm,
      );

      const isEligibleGate = (reflectivity: null | number, gateIndex: number) =>
        isEligibleReflectivity(reflectivity) &&
        isGateDistanceInRange(distanceAt(gateIndex));
      const farthestGateIndex = gates.findLastIndex(isEligibleGate);
      if (farthestGateIndex === -1) continue;

      const tiltSine = Math.sin(tiltRadians);
      maxHeightAboveAntennaKm = Math.max(
        maxHeightAboveAntennaKm,
        getBeamHeight(
          Math.max(0, firstGateKm + farthestGateIndex * gateSizeKm),
          tiltSine,
        ),
      );

      if (tiltSine < 0) {
        const nearestGateIndex = gates.findIndex(isEligibleGate);
        maxHeightAboveAntennaKm = Math.max(
          maxHeightAboveAntennaKm,
          getBeamHeight(
            Math.max(0, firstGateKm + nearestGateIndex * gateSizeKm),
            tiltSine,
          ),
        );
      }
    }
  }
  const [start, end] = extent(timestamps);
  const timeDomain: [number, number] | null =
    start === undefined || end === undefined ? null : [start, end];

  const stream = streamWeb.ReadableStream.from(
    getRadials(radar),
  ) as ReadableStream<NexradElevations[number]>;

  const maxBeamHeightKm = Math.max(
    0,
    maxHeightAboveAntennaKm + (antennaHeightKm ?? 0),
  );

  return {
    antennaHeightKm: antennaHeightKm ?? 0,
    eastWestDistanceDomain,
    maxBeamHeightKm,
    maxDistanceKm,
    northSouthDistanceDomain,
    stream,
    timeDomain,
  };
}
export type fetchNexradRadialsStream = typeof fetchNexradRadialsStream;

function isEligibleReflectivity(reflectivity: null | number) {
  return (
    reflectivity !== null &&
    Number.isFinite(reflectivity) &&
    reflectivity >= reflectivityDomain[0] &&
    reflectivity <= reflectivityDomain[1]
  );
}

function gateDistanceKm(
  firstGateKm: number,
  gateSizeKm: number,
  gateIndex: number,
  elevationCosine: number,
) {
  return Math.max(0, (firstGateKm + gateIndex * gateSizeKm) * elevationCosine);
}

function isGateDistanceInRange(distanceKm: number) {
  return Number.isFinite(distanceKm) && distanceKm <= gateDistanceLimitKm;
}

async function* getRadials(radar: Level2Radar) {
  const sampleRandom = randomLcg(sampleSeed);

  for (const sweepIndex of radar.listElevations()) {
    radar.setElevation(sweepIndex);

    const reflectivities = radar.getHighresReflectivity();
    const header = radar.getHeader();

    const entries = header.entries();

    for (const [radialIndex, header] of entries) {
      const { azimuth, elevation_angle: elevation } = header;

      const radial = reflectivities[radialIndex];

      if (!Number.isFinite(elevation) || !radial?.moment_data.length) continue;

      const { moment_data: gates } = radial;

      const elevationCosine = Math.cos((elevation * Math.PI) / 180);

      const timestamp =
        getRadarTimestamp(header.julian_date, header.mseconds) ?? null;

      let sampled = false;

      for (const [gateIndex, reflectivity] of gates.entries()) {
        if (!isEligibleReflectivity(reflectivity)) continue;

        const distanceKm = gateDistanceKm(
          radial.first_gate,
          radial.gate_size,
          gateIndex,
          elevationCosine,
        );

        if (!isGateDistanceInRange(distanceKm)) continue;

        if (!sampled) {
          if (sampleRandom() >= radialSampleRate) break;
          sampled = true;
        }

        yield {
          azimuth: Number.isFinite(azimuth) ? azimuth : null,
          distanceKm,
          gateIndex,
          radialElevation: elevation,
          radialIndex,
          reflectivity,
          sweepIndex,
          timestamp,
        };
      }
    }
  }
}
