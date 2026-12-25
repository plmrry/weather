"use client";

import React from "react";
import { Button } from "@base-ui/react/button";
import { ScrollArea } from "@base-ui/react/scroll-area";

const styleGreen = "color: green; font-weight: bold;";
const stylePink = "color: pink; font-weight: bold;";

class StopTaskError extends Error {
  constructor() {
    super("Stop task.");
    this.name = "StopTaskError";
  }
}

interface Log {
  data?: any;
  namespace?: string;
  timeNow: number;
  timeOrigin: number;
}

const numberFormatter = new Intl.NumberFormat("en-US", {
  style: "decimal",
  useGrouping: true,
});

export function NexradViewerClient(props: {
  getWorkflowStreams: () => Promise<
    Array<{ namespace: string; readable: ReadableStream<string> }>
  >;
}) {
  const [logs, setLogs] = React.useState<Log[]>([]);

  const logsRef = React.useRef<Log[]>([]);

  const [started, setStarted] = React.useState<boolean>(false);

  const [failed, setFailed] = React.useState<boolean>(false);

  const [isPending, startTransition] = React.useTransition();

  const readWorkflowStream = async ({
    namespace,
    readable,
  }: {
    namespace: string;
    readable: ReadableStream<string>;
  }) => {
    for await (const chunk of readable) {
      const parsed = JSON.parse(chunk) as Log;
      parsed.namespace = namespace;
      logsRef.current.unshift(parsed);
      setLogs((prevLogs) => [parsed, ...prevLogs]);
    }
  };

  // Each run costs money, so it waits for a click. Starting it on page load let
  // crawlers start thousands of runs.
  const handleStart = () => {
    startTransition(async () => {
      setFailed(false);
      try {
        const streams = await props.getWorkflowStreams();
        for (const { namespace, readable } of streams) {
          console.log(`%c[${namespace}] Reading stream.`, styleGreen);
          void readWorkflowStream({ namespace, readable });
        }
        setStarted(true);
      } catch (error) {
        console.error("Starting the radials workflow failed:", error);
        setFailed(true);
      }
    });
  };

  if (!started) {
    return (
      <div className="flex flex-col items-start gap-2 py-4">
        <Button
          className="rounded-lg border border-border px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 data-disabled:opacity-50"
          disabled={isPending}
          focusableWhenDisabled
          onClick={handleStart}
        >
          {isPending ? "Starting…" : "Process this scan"}
        </Button>
        {failed && (
          <p className="text-sm" role="alert">
            Couldn’t start processing. Try again.
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      <div>Logs: {numberFormatter.format(logs.length)}</div>
      <ScrollArea.Root className="h-70 w-full">
        <ScrollArea.Viewport className="h-full outline outline-white">
          <ScrollArea.Content className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-3 gap-y-4 py-2 ps-3 pe-5 text-xs sm:gap-4">
            {logs.map((log, index) => (
              <div className="col-span-full grid grid-cols-subgrid" key={index}>
                <div>
                  {new Date(log.timeOrigin + log.timeNow).toLocaleTimeString()}
                </div>
                <div>{log.namespace}</div>
                {log.data && (
                  <div className="wrap-anywhere">
                    {JSON.stringify(log.data)?.slice(0, 100)}
                  </div>
                )}
              </div>
            ))}
          </ScrollArea.Content>
        </ScrollArea.Viewport>
      </ScrollArea.Root>
    </>
  );
}
export type NexradViewerClient = typeof NexradViewerClient;

// text-nowrap break-keep whitespace-nowrap

// className="col-span-full grid grid-cols-subgrid items-start justify-start justify-items-start text-start [contain-intrinsic-block-size:auto_1ch] [content-visibility:auto]"
// className="col-span-full grid grid-cols-subgrid [contain-intrinsic-block-size:auto_1ch] [content-visibility:auto]"
