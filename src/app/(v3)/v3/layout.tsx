import { HomeLink } from "./home-link";
import { HowRadarsWork } from "./how-radars-work";
import { RadarLesson } from "./radar-lesson";

export default function RadarLayout(props: { children: React.ReactNode }) {
  return (
    // Isolated, so that Base UI's portals always end up on top.
    <div className="isolate flex min-h-dvh flex-col bg-black text-white">
      <header className="sticky inset-bs-0 z-10 flex h-14 shrink-0 items-center justify-between border-be border-white/15 bg-black px-3">
        <HomeLink />
        <HowRadarsWork>
          <RadarLesson />
        </HowRadarsWork>
      </header>
      {props.children}
    </div>
  );
}
export type RadarLayout = typeof RadarLayout;
