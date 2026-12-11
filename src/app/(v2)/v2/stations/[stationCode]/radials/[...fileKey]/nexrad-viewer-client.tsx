"use client";

import type { Header, HighResData, MessageHeader } from "nexrad-level-2-data";
import * as d3 from "d3";
import React from "react";

const debugStyle = `color: fuchsia; font-weight: bold; font-size: 18px; text-decoration: underline; text-decoration-style: wavy;`;

class BatchEvent<T = any> extends CustomEvent<T[]> {
  public static eventName = "batch";
  constructor(detail: T[]) {
    super(BatchEvent.eventName, {
      bubbles: true,
      cancelable: false,
      detail,
    });
  }
}

class BatchFlushError extends Error {
  constructor() {
    super("Batch flushed.");
    this.name = "BatchFlushError";
  }
}

class Batch<T = any> extends EventTarget {
  private static debugStyle = `color: red; font-weight: bold; font-size: 18px; text-decoration: underline; text-decoration-style: wavy;`;
  private all: T[] = [];
  private batch: T[] = [];
  private controller = new AbortController();

  constructor(firstListener: (event: BatchEvent<T>) => void) {
    Batch.debug(`[constructor] Initializing batch with first listener.`);
    super();
    this.all = [];
    this.batch = [];
    this.addEventListener(BatchEvent.eventName, firstListener);
  }

  public static debug(first: string, ...rest: any[]) {
    console.debug(`%c[Batch] ${first}`, this.debugStyle, ...rest);
  }

  public static useBatchState<U = any>(): [U[], Batch<U>] {
    const [state, setState] = React.useState<U[]>([]);

    const batch = React.useMemo(function createBatch() {
      return new Batch<U>((batchEvent: BatchEvent<U>) => {
        Batch.debug(
          `[useBatchState] Calling setState with ${batchEvent.detail.length} items.`,
        );
        setState((prev: U[]): U[] => [...(prev as U[]), ...batchEvent.detail]);
      });
    }, []);

    return [state, batch];
  }

  public async addToBatch(item: T) {
    this.batch.push(item);
    this.all.push(item);
    const signal = await this.abort();
    void scheduler
      .postTask(
        async () => {
          React.startTransition(() => {
            signal.throwIfAborted?.();
            Batch.debug(
              `[addToBatch] FLUSH ${this.batch.length} / ${this.all.length}`,
            );
            this.dispatchEvent(new BatchEvent(this.batch));
            this.batch = [];
          });
        },
        { delay: 100, priority: "background", signal },
      )
      .catch((err) => {
        if (!(err instanceof BatchFlushError)) {
          console.error(`[addToBatch] Unexpected error: ${err}`);
        }
      });
    return this.all;
  }

  private async abort() {
    this.controller?.abort(new BatchFlushError());
    await scheduler.yield();
    this.controller = new AbortController();
    return this.controller.signal;
  }
}

export function NexradViewerClient(props: {
  getElevationData: () => Promise<
    AsyncGenerator<{
      elevationNumber: number;
      numRadials: number;
    }>
  >;
  getHighResData: (params: {
    elevationNumber: number;
    radialNumber: number;
  }) => Promise<
    AsyncGenerator<{ header: MessageHeader; highResData: HighResData }>
  >;
  getRadialHeaders: (params: { elevationNumber: number }) => Promise<
    AsyncGenerator<{
      radialHeader: MessageHeader;
    }>
  >;
  radarHeader: Promise<Header>;
}) {
  const radarHeader = React.use(props.radarHeader);

  const [elevationData, setElevationData] = React.useState<
    { elevationNumber: number; numRadials: number }[]
  >([]);

  const [radialHeaders, batch] = Batch.useBatchState<{
    radialHeader: MessageHeader;
  }>();

  const radialHeadersByElevation = React.useMemo(() => {
    const headers = radialHeaders.map((d) => d.radialHeader);
    const object = Object.groupBy(headers, (header) => header.elevation_number);
    return new Map(Object.entries(object));
  }, [radialHeaders]) as Map<string, MessageHeader[]>;

  const getElevationData = async () => {
    console.debug(`%c[getElevationData] Start.`, debugStyle);
    const generator = await props.getElevationData();
    const elevationData = await Array.fromAsync(generator);
    React.startTransition(async () => {
      setElevationData(elevationData);
    });
    return elevationData;
  };

  const getRadialHeaders = async (
    elevationData: { elevationNumber: number }[],
  ) => {
    console.debug(`%c[getRadialHeaders] Start.`, debugStyle);
    const elevationNumbers = elevationData.map((d) => d.elevationNumber);

    console.debug(
      `%c[getRadialHeaders] Elevation Numbers: ${JSON.stringify(elevationNumbers)}`,
      debugStyle,
    );

    let allRadialHeaders: { radialHeader: MessageHeader }[] = [];

    for (const elevationNumber of elevationNumbers) {
      await new Promise((resolve) => setTimeout(resolve, 1));

      const generator = await props.getRadialHeaders({ elevationNumber });

      for await (const obj of generator) {
        allRadialHeaders = await batch.addToBatch(obj);
      }
    }

    return allRadialHeaders;
  };

  const onceRef = React.useRef(false);

  React.useEffect(() => {
    if (!onceRef.current) {
      onceRef.current = true;
      void getElevationData()
        .then((elevationData) => getRadialHeaders(elevationData))
        .then(async function afterRadials(radials) {
          console.debug(
            `%c[afterRadials] Radials fetched: ${radials.length}`,
            debugStyle,
          );
        });
    }
    return () => {};
  }, []);

  React.useEffect(() => {
    console.debug(
      `%c[radialHeaders] Updated: ${radialHeaders.length}`,
      debugStyle,
      radialHeaders.at(-1),
    );
  }, [radialHeaders]);

  return (
    <>
      <pre className="sr-only max-w-[50dvw] text-xs">
        {JSON.stringify(radarHeader, null, 2)}
      </pre>
      <h3>Radial Headers: {radialHeaders.length}</h3>
      <dl className="grid grid-cols-6 gap-4 text-xs" role="grid">
        {elevationData.map(({ elevationNumber, numRadials }) => {
          const radialHeaders =
            radialHeadersByElevation.get(String(elevationNumber)) ?? [];
          const firstHeader = radialHeaders.at(0);
          const gateCountExtent = d3.extent(
            radialHeaders,
            (d) => d?.reflect?.gate_count ?? 0,
          );
          return (
            <React.Fragment key={elevationNumber}>
              <div role="cell">
                <dt>Elevation Number</dt>
                <dd>{elevationNumber}</dd>
              </div>
              <div role="cell">
                <dt>Radials</dt>
                <dd>
                  {radialHeaders.length} / {numRadials}
                </dd>
              </div>
              <div role="cell">
                <dt>Gate Count</dt>
                <dd>
                  {gateCountExtent[0]} to {gateCountExtent[1]}
                </dd>
              </div>
              <div role="cell">
                <dt>Radial Length</dt>
                <dd>{firstHeader?.radial_length}</dd>
              </div>
              <div className="-col-end-1" role="cell"></div>
            </React.Fragment>
          );
        })}
      </dl>
      <button
        className="cursor-pointer p-6 ring ring-amber-500"
        onClick={async () => {
          console.log("Getting elevations.");
          // const elevationsGenerator = await props.getElevations();
          // const elevations: number[] = [];
          // for await (const elevation of elevationsGenerator) {
          //   console.count(`Elevation`);
          //   elevations.push(elevation);
          // }
          // console.log("Elevations:", elevations.length);
          // setElevations(elevations);
          // const radialCounts: {
          //   elevationNumber: number;
          //   numRadials: number;
          // }[] = [];
          // for (const elevationNumber of elevations) {
          //   const radialCountGenerator = await props.getRadialCounts({
          //     elevationNumber,
          //   });
          //   for await (const radialCount of radialCountGenerator) {
          //     console.log(
          //       `Elevation: ${elevationNumber} Radials: ${radialCount.numRadials}`,
          //     );
          //     radialCounts.push(radialCount);
          //   }
          // }
          // console.log("Radial counts:", radialCounts);

          // for (const { elevationNumber, numRadials } of radialCounts) {
          //   for (const radialNumber of d3.range(numRadials)) {
          //     const highResDataGenerator = await props.getHighResData({
          //       elevationNumber,
          //       radialNumber,
          //     });
          //     for await (const highResData of highResDataGenerator) {
          //       console.count(`High-res reflectivity`);
          //       console.log(`High-res data:`, highResData);
          //     }
          //   }
          // }
        }}
      >
        Start
      </button>
    </>
  );
}
export type NexradViewerClient = typeof NexradViewerClient;
