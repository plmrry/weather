import { InterestingStations } from "./interesting-stations";
import { recentScans } from "./recent-scans";

export default function Version2Page() {
  return (
    <div className="w-[calc(100dvw-2rem)] max-w-5xl">
      <InterestingStations scans={recentScans} />
    </div>
  );
}
export type Version2Page = typeof Version2Page;
