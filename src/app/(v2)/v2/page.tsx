import { InterestingStations } from "./interesting-stations";
import { recentScans } from "./recent-scans";

export default function Version2Page() {
  return (
    <div className="w-full max-w-5xl">
      <InterestingStations scans={recentScans} />
    </div>
  );
}
export type Version2Page = typeof Version2Page;
