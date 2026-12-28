import { getCache } from "@vercel/functions";
import type { Pattern, PatternKind } from "./find-patterns.ts";
import type { ShownMoment } from "./records.ts";

export type Finding = {
  scanKey: string;
  station: string;
  stationName: string;
  timestamp: number;
} & Pattern;

export type FindingsReport = {
  findings: Finding[];
  finishedAt: number;
  /** Radars with a recent scan that could be read. */
  radarsRead: number;
};

const reportKey = "latest-report";
const secondsPerWeek = 7 * 86_400;

/**
 * Only the latest report matters and the next daily run replaces it, so it
 * lives in the Runtime Cache instead of a database. It is kept for a week so
 * that a late or failed run leaves the previous report up.
 */
function openCache() {
  return getCache({ namespace: "workflow-radar-findings" });
}

export async function saveFindingsReport(report: FindingsReport) {
  await openCache().set(reportKey, report, {
    name: "Latest radar findings",
    ttl: secondsPerWeek,
  });
}
export type saveFindingsReport = typeof saveFindingsReport;

export async function readFindingsReport() {
  const report = await openCache().get(reportKey);
  return (report ?? null) as FindingsReport | null;
}
export type readFindingsReport = typeof readFindingsReport;

export const patternLabels: Record<PatternKind, string> = {
  debris: "Possible tornado debris",
  downpour: "Intense storm core",
  hail: "Possible hail",
  line: "Storm line",
  rotation: "Rotating storm",
  widespread: "Widespread rain or snow",
  wildlife: "Birds, bats or insects",
};

/** The view that shows each kind of pattern best. */
const patternViews: Record<PatternKind, { moment: ShownMoment; view: string }> =
  {
    debris: { moment: "VEL", view: "plan" },
    downpour: { moment: "REF", view: "volume" },
    hail: { moment: "REF", view: "plan" },
    line: { moment: "REF", view: "contours" },
    rotation: { moment: "VEL", view: "plan" },
    widespread: { moment: "REF", view: "volume" },
    wildlife: { moment: "REF", view: "plan" },
  };

export function toFindingHref(
  finding: Pick<
    Finding,
    "azimuth" | "groundKm" | "kind" | "scanKey" | "station"
  >,
) {
  const { moment, view } = patternViews[finding.kind];
  const search = new URLSearchParams({
    azimuth: finding.azimuth.toFixed(0),
    distance: finding.groundKm.toFixed(0),
    moment,
    scan: finding.scanKey,
    view,
  });
  return `/v3/${finding.station}?${search}`;
}
export type toFindingHref = typeof toFindingHref;
