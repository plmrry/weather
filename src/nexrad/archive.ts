export const archiveOrigin = "https://unidata-nexrad-level2.s3.amazonaws.com";

export type Scan = { key: string; timestamp: number };

const dayMilliseconds = 86_400_000;
const scanName =
  /([A-Z0-9]{4})(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})_V0\d$/;

export function isStationCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z][A-Z0-9]{3}$/.test(value);
}
export type isStationCode = typeof isStationCode;

/** Reads the station and time out of a file key, or null if it isn't one. */
export function parseScanKey(key: string) {
  const match = scanName.exec(key);
  if (!match) return null;
  const [, station, year, month, day, hours, minutes, seconds] = match;
  const timestamp = Date.parse(
    `${year}-${month}-${day}T${hours}:${minutes}:${seconds}Z`,
  );
  const expected = `${year}/${month}/${day}/${station}/`;
  if (Number.isNaN(timestamp) || !key.startsWith(expected)) return null;
  return { key, station, timestamp };
}
export type parseScanKey = typeof parseScanKey;

/** The most recent scans at or before a time, oldest first. */
export async function listScans(
  station: string,
  options: { count: number; signal?: AbortSignal; until: number },
): Promise<Scan[]> {
  const today = await listDay(station, options.until, options.signal);
  const scans = today.filter(({ timestamp }) => timestamp <= options.until);
  if (scans.length < options.count) {
    const yesterday = options.until - dayMilliseconds;
    scans.unshift(...(await listDay(station, yesterday, options.signal)));
  }
  return scans.slice(-options.count);
}
export type listScans = typeof listScans;

async function listDay(station: string, time: number, signal?: AbortSignal) {
  const day = new Date(time).toISOString().slice(0, 10).replaceAll("-", "/");
  const url = new URL(archiveOrigin);
  // A day is at most a few hundred files, well inside one page of 1,000.
  url.search = new URLSearchParams({
    "list-type": "2",
    prefix: `${day}/${station}/`,
  }).toString();
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) {
    throw new Error(`The radar archive returned ${response.status}`);
  }
  const listing = await response.text();
  return Array.from(listing.matchAll(/<Key>([^<]+)<\/Key>/g)).flatMap(
    ([, key]): Scan[] => {
      const scan = parseScanKey(key);
      return scan ? [{ key: scan.key, timestamp: scan.timestamp }] : [];
    },
  );
}

export async function openScan(key: string, signal?: AbortSignal) {
  const response = await fetch(`${archiveOrigin}/${key}`, { signal });
  if (!response.ok || !response.body) {
    throw new Error(`The radar archive returned ${response.status}`);
  }
  return {
    size: Number(response.headers.get("content-length")) || 0,
    stream: response.body as ReadableStream<Uint8Array>,
  };
}
export type openScan = typeof openScan;
