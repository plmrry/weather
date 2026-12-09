import type { NextRequest } from "next/server";
import { io } from "next/cache";
import { NextResponse } from "next/server";
import { streamRadar } from "./stream-radar";

export async function GET(request: NextRequest) {
  await io();
  const encoder = new TextEncoder();
  const cancellation = new AbortController();
  const signal = AbortSignal.any([request.signal, cancellation.signal]);
  const readings = encodeReadings();

  async function* encodeReadings() {
    for await (const record of streamRadar(signal)) {
      yield encoder.encode(JSON.stringify(record) + "\n");
    }
  }

  const body = new ReadableStream(
    {
      async cancel() {
        cancellation.abort();
        await readings.return(undefined);
      },
      async pull(controller) {
        const { done, value } = await readings.next();
        if (done) {
          controller.close();
        } else {
          controller.enqueue(value);
        }
      },
    },
    { highWaterMark: 1 },
  );

  return new NextResponse(body, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/x-ndjson; charset=utf-8",
    },
  });
}
export type GET = typeof GET;
