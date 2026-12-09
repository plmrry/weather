import type React from "react";
import Link from "next/link";

export default function Version2Layout(props: { children: React.ReactNode }) {
  return (
    <main className="grid grid-cols-1 justify-items-center gap-y-6 px-4">
      <header className="mbs-10 flex flex-col items-center justify-center gap-3 text-center">
        <span aria-label="Coffee" className="text-9xl leading-none" role="img">
          ☕
        </span>
        <h1 className="font-pixel text-5xl leading-none text-balance text-primary">
          Weather Café
        </h1>
        <nav aria-label="Radar">
          <Link
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href="/v2/radar-list"
          >
            All stations
          </Link>
          <div>Breadcrumbs</div>
        </nav>
      </header>
      {props.children}
    </main>
  );
}
export type Version2Layout = typeof Version2Layout;
