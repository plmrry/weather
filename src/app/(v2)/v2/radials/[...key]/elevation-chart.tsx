"use client";

import * as d3 from "d3";
import React from "react";

async function* batchChunks<T>(source: AsyncIterable<T>, batchSize: number) {
  let batch: T[] = [];

  for await (const chunk of source) {
    batch.push(chunk);

    if (batch.length === batchSize) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      yield batch;
      batch = [];
    }
  }

  if (batch.length > 0) {
    yield batch;
  }
}

const yAccessor = (d: { radialElevation: number }) => d.radialElevation;

const yMin = 0;
const yMax = 7;

const yDomain: [number, number] = [yMin, yMax];
const yRange: [number, number] = [100, 0];

const yNumTicks = 5;

const yScale = d3.scaleLinear(yDomain, yRange).nice(yNumTicks);

const yTickFormat = (d: number) => yScale.tickFormat(yNumTicks)(d) + "°";

const yTicks = yScale.ticks(yNumTicks);

const xAccessor = (d: { timestamp: number }) => new Date(d.timestamp);

const xRange: [number, number] = [0, 100];

const xNumTicks = 6;

export function ElevationChart(props: {
  streamPromise?: Promise<ReadableStream<string>>;
}) {
  const stream = props.streamPromise ? React.use(props.streamPromise) : null;

  const [data, setData] = React.useState<
    { radialElevation: number; timestamp: number }[]
  >([]);

  console.log("data", data.at(-2));

  const xExtent = d3.extent(data, xAccessor) as [Date, Date];

  const xDomain = xExtent;

  const xScale = d3.scaleUtc(xDomain, xRange).nice(xNumTicks);

  const xTicks = xScale.ticks(xNumTicks);

  const xTickFormat = xScale.tickFormat(xNumTicks, "%H:%M:%S");

  const readStream = React.useCallback(async (stream: ReadableStream) => {
    if (stream.locked) return;
    for await (const chunks of batchChunks(stream, 200)) {
      const parsed = chunks.map((chunk) => JSON.parse(chunk));
      const frame = Promise.withResolvers<void>();

      requestAnimationFrame(() => {
        React.startTransition(() => {
          setData((data) => [...data, ...parsed]);
          frame.resolve();
        });
      });

      await frame.promise;
    }
  }, []);

  React.useEffect(() => {
    if (!stream) return;
    void readStream(stream);
  }, [stream, readStream]);

  return (
    <figure className="relative h-80 overflow-hidden rounded-lg border border-border bg-card ps-16 pe-10.5 pbs-4 pbe-12.5 font-mono text-xs text-muted-foreground">
      <div className="@container relative size-full">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {yTicks.map((tick) => (
            <div
              className="absolute inset-x-0 h-px bg-border"
              key={tick}
              style={{ insetBlockStart: `${yScale(tick)}%` }}
            />
          ))}
          {yTicks.map((tick) => (
            <div
              className="absolute inset-e-full me-2 -translate-y-1/2"
              key={tick}
              style={{ insetBlockStart: `${yScale(tick)}%` }}
            >
              {yTickFormat(tick)}
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {xTicks.map((tick) => (
            <div
              className="absolute inset-y-0 w-px bg-border"
              key={tick.toString()}
              style={{ insetInlineStart: `${xScale(tick)}%` }}
            >
              <div className="absolute inset-s-0 inset-bs-full mbs-2 -translate-x-1/2 whitespace-nowrap @max-md:data-compact-hidden:hidden">
                {xTickFormat(tick)}
              </div>
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 inset-bs-full mbs-7 text-center text-foreground"
        >
          Time (UTC)
        </div>
        {data.map((point, index) => (
          <div
            className="absolute size-1 -translate-x-1/2 translate-y-1/2 rounded-full bg-primary"
            key={index}
            style={{
              insetBlockStart: `${yScale(yAccessor(point))}%`,
              insetInlineStart: `${xScale(xAccessor(point))}%`,
            }}
          />
        ))}
      </div>
    </figure>
  );
}

// const xMin = new Date(`2026-12-08T00:00:00Z`);
// const xMax = new Date(+xMin + 1e3 * 1e3);

// const xDomain: [Date, Date] = [xMin, xMax];
// const xRange: [number, number] = [0, 100];

// const xNumTicks = 4;

// const xScale = d3.scaleUtc(xDomain, xRange).nice(xNumTicks);

// const xTickFormat = xScale.tickFormat(xNumTicks, "%H:%M:%S");

// const xTicks = xScale.ticks(xNumTicks);

// function ElevationChart(props: { lines?: string[] }) {
//   return (
//     <figure className="relative h-80 overflow-hidden rounded-lg border border-border bg-card ps-16 pe-10.5 pbs-4 pbe-12.5 font-mono text-xs text-muted-foreground">
//       <div className="@container relative size-full">
//         <div
//           aria-hidden="true"
//           className="pointer-events-none absolute inset-0"
//         >
//           {yTicks.map((tick) => (
//             <div
//               className="absolute inset-x-0 h-px bg-border"
//               key={tick}
//               style={{ insetBlockStart: `${yScale(tick)}%` }}
//             />
//           ))}
//           {yTicks.map((tick) => (
//             <div
//               className="absolute inset-e-full me-2 -translate-y-1/2"
//               key={tick}
//               style={{ insetBlockStart: `${yScale(tick)}%` }}
//             >
//               {yTickFormat(tick)}
//             </div>
//           ))}
//         </div>
//         <div
//           aria-hidden="true"
//           className="pointer-events-none absolute inset-0"
//         >
//           {xTicks.map((tick) => (
//             <div
//               className="absolute inset-y-0 w-px bg-border"
//               key={tick.toString()}
//               style={{ insetInlineStart: `${xScale(tick)}%` }}
//             >
//               <div className="absolute inset-s-0 inset-bs-full mbs-2 -translate-x-1/2 whitespace-nowrap @max-md:data-compact-hidden:hidden">
//                 {xTickFormat(tick)}
//               </div>
//             </div>
//           ))}
//         </div>
//         <div
//           aria-hidden="true"
//           className="absolute inset-x-0 inset-bs-full mbs-7 text-center text-foreground"
//         >
//           Time (UTC)
//         </div>
//       </div>
//     </figure>
//   );
// }
