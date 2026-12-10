"use client";

import type { MessageHeader } from "nexrad-level-2-data";
import React from "react";

export function NexradTestClient(props: {
  body?: Promise<MessageHeader[]>;
  getDoubleGenerator?: (id?: number) => Promise<AsyncGenerator>;
  getRadialGenerator?: () => Promise<AsyncGenerator>;
  listElevations?: () => Promise<number[]>;
  listScans?: () => Promise<AsyncGenerator>;
}) {
  const [elevations, setElevations] = React.useState<null | number[]>(null);
  const [scans, setScans] = React.useState<any[] | null>(null);
  // const body = props.body ? React.use(props.body) : null;

  // React.useEffect(() => {
  //   if (body) {
  //     // console.log(body);
  //     // const typedArray = new Uint8Array(
  //     //   body
  //     //     .map((header) => JSON.stringify(header))
  //     //     .join("")
  //     //     .split("")
  //     //     .map((c) => c.charCodeAt(0)),
  //     // );
  //     // const radar = new Level2Radar(typedArray);
  //     console.log(body.length);
  //   }
  // }, [body]);

  return (
    <div>
      <p>Test Loader</p>
      <button
        className="cursor-pointer p-6 ring ring-amber-500"
        onClick={async () => {
          React.startTransition(async () => {
            const result = await props.listScans?.();

            for await (const scan of result ?? []) {
              console.log("scan", scan);
              // setScans((prev) => [...(prev ?? []), scan]);
            }
          });
        }}
      >
        List Radials
      </button>
      <button
        className="cursor-pointer p-6 ring ring-amber-500"
        onClick={async () => {
          React.startTransition(async () => {
            const generator = await props.getRadialGenerator?.();
          });
        }}
      >
        Get Radial Fetcher
      </button>
      <button
        className="cursor-pointer p-6 ring ring-amber-500"
        onClick={async () => {
          const generator = await props.getDoubleGenerator?.(Math.floor(Math.random() * 1000000));

          for await (const value of generator ?? []) {
            console.log("double generator value", value);
          }
        }}
      >
        Double Test
      </button>
    </div>
  );
}
