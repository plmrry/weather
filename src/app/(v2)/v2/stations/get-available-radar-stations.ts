import { XMLParser } from "fast-xml-parser";
import { cacheLife } from "next/cache";
import { getUsRadarStations } from "../get-us-radar-stations";

const parser = new XMLParser({
  isArray: (name) => name === "CommonPrefixes",
  parseTagValue: false,
});

type ArchiveListing = {
  ListBucketResult?: {
    CommonPrefixes?: { Prefix: string }[];
    IsTruncated: "false" | "true";
    NextContinuationToken?: string;
  };
};

export async function getAvailableRadarStations(dates: Date[]) {
  const archiveListings = dates.map((date) => {
    const prefix = date.toISOString().slice(0, 10).replaceAll("-", "/");
    return getArchivedStationIds(`${prefix}/`);
  });
  const [catalog, dailyStationIds] = await Promise.all([
    getUsRadarStations(),
    Promise.all(archiveListings),
  ]);
  const availableIds = new Set(dailyStationIds.flat());

  return catalog
    .filter((station) => availableIds.has(station.id))
    .toSorted((left, right) => left.name.localeCompare(right.name));
}
export type getAvailableRadarStations = typeof getAvailableRadarStations;

async function getArchivedStationIds(prefix: string) {
  "use cache: remote";
  cacheLife("hours");

  const url = new URL("https://unidata-nexrad-level2.s3.amazonaws.com/");
  url.search = new URLSearchParams({
    delimiter: "/",
    "list-type": "2",
    prefix,
  }).toString();
  const signal = AbortSignal.timeout(8000);
  const stationIds: string[] = [];
  let continuationToken: string | undefined;

  do {
    if (continuationToken) {
      url.searchParams.set("continuation-token", continuationToken);
    }

    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(
        `NEXRAD archive returned ${response.status} for ${prefix}`,
      );
    }

    const listing: ArchiveListing = parser.parse(await response.text());
    const page = listing.ListBucketResult;
    if (page?.IsTruncated !== "true" && page?.IsTruncated !== "false") {
      throw new Error(`Invalid NEXRAD archive listing for ${prefix}`);
    }

    for (const entry of page.CommonPrefixes ?? []) {
      stationIds.push(entry.Prefix.slice(prefix.length, -1));
    }

    continuationToken = page.NextContinuationToken;
    if (page.IsTruncated === "true" && !continuationToken) {
      throw new Error(
        `Missing NEXRAD archive continuation token for ${prefix}`,
      );
    }
  } while (continuationToken);

  return stationIds;
}
