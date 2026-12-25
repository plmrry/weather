import React from "react";
import { Breadcrumbs } from "./breadcrumbs";

export default function Version2Layout(props: { children: React.ReactNode }) {
  return (
    <main className="grid grid-cols-1 justify-items-center gap-y-6 px-4">
      <header className="mbs-6 flex flex-col items-center justify-center gap-3 text-center sm:mbs-10">
        <span
          aria-label="Coffee"
          className="text-7xl leading-none sm:text-9xl"
          role="img"
        >
          ☕
        </span>
        <h1 className="font-mono text-4xl leading-none text-balance text-primary sm:text-5xl">
          Weather Café
        </h1>
        <React.Suspense name="Breadcrumbs">
          <Breadcrumbs />
        </React.Suspense>
      </header>
      {props.children}
    </main>
  );
}
export type Version2Layout = typeof Version2Layout;
