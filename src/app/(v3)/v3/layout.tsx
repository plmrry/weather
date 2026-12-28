import Link from "next/link";
import { Explain } from "./explain";
import { nexradExplanation } from "./explanations";
import { HowRadarsWork } from "./how-radars-work";
import { RadarLesson } from "./radar-lesson";

export default function RadarLayout(props: { children: React.ReactNode }) {
  return (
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

function HomeLink() {
  return (
    <Link
      aria-label="Weather Café"
      className="rounded-full text-2xl leading-none hover:bg-white/15 hover:underline"
      href="/v3"
    >
      ☕ Weather Café <Explain {...nexradExplanation} />
    </Link>
  );
}
type HomeLink = typeof HomeLink;
