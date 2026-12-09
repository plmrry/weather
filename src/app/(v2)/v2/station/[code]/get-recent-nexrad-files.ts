import { XMLParser } from "fast-xml-parser";

const dayMilliseconds = 86_400_000;
const radarFileName =
  /^([A-Z0-9]{4})(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})(?:_V\d{2})?(?:\.(?:ar2v|gz))?$/;
const parser = new XMLParser({
  isArray: (name) => name === "Contents",
  parseTagValue: false,
});

type ArchiveListing = {
  ListBucketResult?: {
    Contents?: { Key: string }[];
    IsTruncated: "false" | "true";
    NextContinuationToken?: string;
  };
};

export async function getRecentNexradFiles(stationCode: string, now: number) {
  const start = now - 2 * dayMilliseconds;
  const dailyKeys = await Promise.all(
    [start, start + dayMilliseconds, now].map((time) => {
      const date = new Date(time)
        .toISOString()
        .slice(0, 10)
        .replaceAll("-", "/");
      return getArchiveKeys(`${date}/${stationCode}/`);
    }),
  );

  return dailyKeys
    .flat()
    .flatMap((key) => {
      const name = key.slice(key.lastIndexOf("/") + 1);
      const match = radarFileName.exec(name);
      if (!match) return [];

      const [, code, year, month, day, hours, minutes, seconds] = match;
      if (code !== stationCode) return [];

      const timestamp = Date.parse(
        `${year}-${month}-${day}T${hours}:${minutes}:${seconds}Z`,
      );
      return timestamp >= start && timestamp <= now ? [{ key, timestamp }] : [];
    })
    .toSorted((left, right) => right.timestamp - left.timestamp);
}
export type getRecentNexradFiles = typeof getRecentNexradFiles;

async function getArchiveKeys(prefix: string) {
  const url = new URL("https://unidata-nexrad-level2.s3.amazonaws.com/");
  url.search = new URLSearchParams({ "list-type": "2", prefix }).toString();
  const signal = AbortSignal.timeout(8000);
  const keys: string[] = [];
  const seenTokens = new Set<string>();
  let continuationToken: string | undefined;

  do {
    if (continuationToken) {
      url.searchParams.set("continuation-token", continuationToken);
    }

    const response = await fetch(url, { cache: "no-store", signal });
    if (!response.ok) {
      throw new Error(
        `NEXRAD archive returned ${response.status} for ${prefix}`,
      );
    }

    const listing: ArchiveListing = parser.parse(await response.text(), true);
    const page = listing.ListBucketResult;
    if (page?.IsTruncated !== "true" && page?.IsTruncated !== "false") {
      throw new Error(`Invalid NEXRAD archive listing for ${prefix}`);
    }

    for (const entry of page.Contents ?? []) {
      if (typeof entry?.Key !== "string" || !entry.Key.startsWith(prefix)) {
        throw new Error(`Invalid NEXRAD archive key for ${prefix}`);
      }
      keys.push(entry.Key);
    }

    if (page.IsTruncated === "false") break;

    continuationToken = page.NextContinuationToken;
    if (
      typeof continuationToken !== "string" ||
      !continuationToken ||
      seenTokens.has(continuationToken)
    ) {
      throw new Error(
        `Invalid NEXRAD archive continuation token for ${prefix}`,
      );
    }
    seenTokens.add(continuationToken);
  } while (continuationToken);

  return keys;
}
