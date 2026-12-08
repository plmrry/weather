"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React from "react";

function useReadStream() {
  const [lines, setLines] = React.useState<any[]>([]);
  const readStream = React.useCallback(async (stream: ReadableStream) => {
    if (stream.locked) return;

    const piped = stream.pipeThrough(new TextDecoderStream());

    for await (const chunk of piped) {
      const lines = chunk.split("\n").filter(Boolean);
      for (const line of lines) {
        setLines((lines) => [...lines, line]);
      }
    }
  }, []);
  return {
    lines,
    readStream,
  };
}

function useStream(stream: ReadableStream<any> | undefined) {
  const [chunks, setChunks] = React.useState<any[]>([]);

  const readStream = React.useCallback(
    async (stream: ReadableStream) => {
      if (stream.locked) return;

      const piped = stream.pipeThrough(new TextDecoderStream());

      for await (const chunk of piped) {
        const lines = chunk.split("\n").filter(Boolean);
        for (const line of lines) {
          setChunks((chunks) => [...chunks, JSON.parse(line)]);
        }
      }
    },
    [stream],
  );

  React.useEffect(() => {
    if (stream) void readStream(stream);
  }, [stream, readStream]);

  return chunks;
}

export function NexradListClient(props: { stream: ReadableStream<any> }) {
  const chunks = useStream(props.stream);
  const searchParams = useSearchParams();

  return (
    <>
      {chunks.map((chunk, index) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set("key", chunk.Key);
        const href = `?${params}`;

        return (
          <li className="col-span-full grid grid-cols-subgrid" key={index}>
            <div className="col-span-3">
              <dt>Key</dt>
              <dd>
                <Link
                  href={href}
                  onNavigate={(event) => {
                    event.preventDefault();
                    if (window.location.search !== href) {
                      window.history.pushState(null, "", href);
                    }
                  }}
                  prefetch={false}
                >
                  {chunk.Key}
                </Link>
              </dd>
            </div>
            <div>
              <dt>Size</dt>
              <dd>{chunk.Size}</dd>
            </div>
          </li>
        );
      })}
    </>
  );
}
export type NexradListClient = typeof NexradListClient;

export function NexradFileClient() {
  const key = useSearchParams().get("key");

  const fetchStream = React.useCallback(async () => {
    if (!key) return undefined;
    const url = `/v2/radials/${key}`;
    console.log("url", url);
    const request = await fetch(url);
    if (!request.body) return undefined;
    return request.body;
  }, [key]);

  const { lines, readStream } = useReadStream();

  React.useEffect(() => {
    void fetchStream().then((stream) => {
      if (stream) void readStream(stream);
    });
  }, [fetchStream, key, readStream]);

  return (
    <div className="w-[calc(100dvw-2rem)] max-w-3xl space-y-3">
      <div className="font-mono text-xs wrap-anywhere text-muted-foreground">
        {key}
      </div>
      <ElevationChart lines={lines} />
    </div>
  );
}

function ElevationChart(props: { lines: string[] }) {
  return (
    <div>
      {props.lines.map((line, index) => (
        <div key={index}>{line}</div>
      ))}
    </div>
  );
}
