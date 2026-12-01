import type React from "react";
import { StreamDemo } from "../stream-demo";

export default function Page(): React.JSX.Element {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
      <StreamDemo />
    </main>
  );
}
export type Page = typeof Page;
