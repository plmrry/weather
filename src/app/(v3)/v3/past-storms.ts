import type { Finding } from "#/nexrad/findings";

type PastStorm = { title: string } & Pick<
  Finding,
  "azimuth" | "detail" | "groundKm" | "kind" | "scanKey" | "station"
>;

/** Scans from the archive that show what each view is good at. */
export const pastStorms: PastStorm[] = [
  {
    azimuth: 309,
    detail: "March 2023. Debris lofted by the tornado, seen from Jackson.",
    groundKm: 109,
    kind: "debris",
    scanKey: "2023/03/25/KDGX/KDGX20230325_010651_V06",
    station: "KDGX",
    title: "Rolling Fork tornado",
  },
  {
    azimuth: 301,
    detail: "August 2020. A wall of wind crossing Iowa, in three dimensions.",
    groundKm: 171,
    kind: "downpour",
    scanKey: "2020/08/10/KDVN/KDVN20200810_172407_V06",
    station: "KDVN",
    title: "Midwest derecho",
  },
  {
    azimuth: 288,
    detail: "April 2024. A slice through the hail core west of Omaha.",
    groundKm: 92,
    kind: "hail",
    scanKey: "2024/04/26/KOAX/KOAX20240426_205150_V06",
    station: "KOAX",
    title: "Nebraska supercell",
  },
  {
    azimuth: 236,
    detail: "September 2025. Not rain: wings leaving Florida after dark.",
    groundKm: 50,
    kind: "wildlife",
    scanKey: "2025/09/20/KJAX/KJAX20250920_032652_V06",
    station: "KJAX",
    title: "Autumn migration",
  },
];
