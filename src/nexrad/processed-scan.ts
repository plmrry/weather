import { getCache } from "@vercel/functions";

/** The scan that the latest daily run processed, and the run that did it. */
export type ProcessedScan = {
  fileKey: string;
  runId: string;
  stationCode: string;
};

const latestKey = "latest-scan";
const secondsPerWeek = 7 * 86_400;

/** Kept for a week so that a failed run leaves the previous scan up. */
function openCache() {
  return getCache({ namespace: "processed-scans" });
}

export async function saveProcessedScan(scan: ProcessedScan) {
  await openCache().set(latestKey, scan, {
    name: "Latest processed radar scan",
    ttl: secondsPerWeek,
  });
}
export type saveProcessedScan = typeof saveProcessedScan;

export async function readProcessedScan() {
  const scan = await openCache().get(latestKey);
  return (scan ?? null) as ProcessedScan | null;
}
export type readProcessedScan = typeof readProcessedScan;
