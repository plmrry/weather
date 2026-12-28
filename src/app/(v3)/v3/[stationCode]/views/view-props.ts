import type { SiteLines } from "#/app/(v3)/v3/get-site-lines";
import type { ShownMoment } from "#/nexrad/records";
import type { Volume } from "#/nexrad/volume";

/** A place the reader picked, relative to the radar. */
export type Probe = { azimuth: number; groundKm: number };

export type ViewProps = {
  elevationNumber: null | number;
  lines: SiteLines;
  moment: ShownMoment;
  onProbe: (probe: Probe) => void;
  probe: Probe;
  revision: number;
  volume: Volume;
};
