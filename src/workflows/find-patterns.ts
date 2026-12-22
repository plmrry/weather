import type { Finding } from "#/nexrad/findings";
import { getUsRadarStations } from "#/app/(v2)/v2/get-us-radar-stations";
import { listScans, openScan } from "#/nexrad/archive";
import { findPatterns, hasLowSweeps } from "#/nexrad/find-patterns";
import { saveFindingsReport } from "#/nexrad/findings";
import { decodeRecord, splitRecords } from "#/nexrad/records";
import { Volume } from "#/nexrad/volume";

type Station = { id: string; name: string };

const stationsPerStep = 8;
const stepsAtOnce = 4;
const radarsAtOnce = 4;
const maxFindings = 60;
const oldestScanMilliseconds = 45 * 60_000;

/**
 * Reads the lowest sweeps of every radar in the country and keeps the scans
 * that look interesting. A schedule starts it; see `vercel.ts`.
 */
export async function findPatternsWorkflow(scheduledAt: string) {
  "use workflow";

  const stations = await listStations();
  const batches: Station[][] = [];
  for (let i = 0; i < stations.length; i += stationsPerStep) {
    batches.push(stations.slice(i, i + stationsPerStep));
  }

  const findings: Finding[] = [];
  let radarsRead = 0;
  for (let i = 0; i < batches.length; i += stepsAtOnce) {
    const results = await Promise.allSettled(
      batches.slice(i, i + stepsAtOnce).map((batch) => scanStations(batch)),
    );
    for (const result of results) {
      if (result.status === "rejected") continue;
      findings.push(...result.value.findings);
      radarsRead += result.value.radarsRead;
    }
  }
  // Publishing an empty report after an outage would look like calm weather.
  if (radarsRead === 0) throw new Error("No radar could be read");

  const best = findings
    .toSorted((left, right) => right.score - left.score)
    .slice(0, maxFindings);
  await publishFindings(best, radarsRead);

  console.log(
    `[find-patterns] ${scheduledAt}: ${findings.length} patterns from ${radarsRead} of ${stations.length} radars`,
  );
  return { findings: best.length, radarsRead };
}

async function listStations(): Promise<Station[]> {
  "use step";
  const stations = await getUsRadarStations();
  console.log(`[find-patterns] ${stations.length} radars to read`);
  return stations.map(({ id, name }) => ({ id, name }));
}

async function scanStations(stations: Station[]) {
  "use step";
  const queue = [...stations];
  const findings: Finding[] = [];
  let failed = 0;
  let radarsRead = 0;

  const work = async () => {
    for (let station = queue.shift(); station; station = queue.shift()) {
      try {
        const found = await scanStation(station);
        if (!found) continue;
        radarsRead++;
        findings.push(...found);
      } catch (error) {
        failed++;
        console.warn(`[find-patterns] ${station.id} failed:`, error);
      }
    }
  };
  await Promise.all(Array.from({ length: radarsAtOnce }, work));

  // One broken file is normal. All of them failing is worth a retry.
  if (failed === stations.length) throw new Error("Every radar failed");
  console.log(
    `[find-patterns] ${stations.map(({ id }) => id).join(" ")}: read ${radarsRead}, found ${findings.length}`,
  );
  return { findings, radarsRead };
}

/** Null when the radar has nothing recent, which happens during upkeep. */
async function scanStation(station: Station): Promise<Finding[] | null> {
  const signal = AbortSignal.timeout(45_000);
  const now = Date.now();
  const [scan] = await listScans(station.id, { count: 1, signal, until: now });
  if (!scan || now - scan.timestamp > oldestScanMilliseconds) return null;

  const { stream } = await openScan(scan.key, signal);
  const volume = new Volume();
  for await (const record of splitRecords(stream)) {
    for (const chunk of decodeRecord(record)) volume.add(chunk);
    // The rest of the file is higher tilts, which the rules don't read.
    if (hasLowSweeps(volume)) break;
  }

  return findPatterns(volume, scan.timestamp).map((pattern) => ({
    ...pattern,
    scanKey: scan.key,
    station: station.id,
    stationName: station.name,
    timestamp: scan.timestamp,
  }));
}

async function publishFindings(findings: Finding[], radarsRead: number) {
  "use step";
  await saveFindingsReport({ findings, finishedAt: Date.now(), radarsRead });
  console.log(`[find-patterns] published ${findings.length} findings`);
}
