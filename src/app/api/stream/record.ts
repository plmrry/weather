import { z } from "zod";

export const MIN_REFLECTIVITY_DBZ = 10;

const azimuthFields = {
  azimuthDegrees: z.number(),
  elevation: z.number(),
  elevationDegrees: z.number(),
  radialIndex: z.number().int().nonnegative(),
};

export const StreamRecord = z.discriminatedUnion("type", [
  z.object({
    archive: z.string(),
    elevations: z.array(
      z.object({ elevation: z.number(), elevationDegrees: z.number() }),
    ),
    endTimestamp: z.iso.datetime().nullable(),
    hasGaps: z.boolean(),
    maxPlottedHeightKm: z.number().positive(),
    maxRangeKm: z.number().positive(),
    station: z.literal("KOKX"),
    timestamp: z.iso.datetime(),
    total: z.number().int().nonnegative(),
    type: z.literal("volume"),
  }),
  z.object({
    ...azimuthFields,
    gateCount: z.number().int().nonnegative(),
    type: z.literal("radial"),
  }),
  z.object({
    ...azimuthFields,
    gateIndex: z.number().int().nonnegative(),
    rangeKm: z.number(),
    reflectivityDbz: z.number().min(MIN_REFLECTIVITY_DBZ),
    type: z.literal("gate"),
  }),
]);
export type StreamRecord = z.infer<typeof StreamRecord>;
