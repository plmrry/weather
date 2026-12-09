import React from "react";
import { Breadcrumbs } from "./breadcrumbs";

export default function Version2Layout(props: { children: React.ReactNode }) {
  return (
    <main className="grid grid-cols-1 justify-items-center gap-y-6 px-4">
      <header className="mbs-10 flex flex-col items-center justify-center gap-3 text-center">
        <span aria-label="Coffee" className="text-9xl leading-none" role="img">
          ☕
        </span>
        <h1 className="font-mono text-5xl leading-none text-balance text-primary-foreground">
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
