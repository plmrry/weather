"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React from "react";

function useStream(stream: ReadableStream<any> | undefined) {
  const [chunks, setChunks] = React.useState<any[]>([]);

  const readStream = React.useCallback(async (stream: ReadableStream) => {
    if (stream.locked) return;

    for await (const chunk of stream) {
      setChunks((chunks) => [...chunks, chunk]);
    }
  }, []);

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
  return (
    <>
      <div>Chunks</div>
    </>
  );
}
