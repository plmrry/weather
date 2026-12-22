import type { RadialChunk } from "./records.ts";
import { decodeRecord } from "./records.ts";

export type DecodeRequest = { bytes: Uint8Array<ArrayBuffer>; id: number };
export type DecodeResponse =
  | { chunks: RadialChunk[]; id: number }
  | { error: string; id: number };

const scope = globalThis as unknown as {
  addEventListener: (
    type: "message",
    listener: (event: MessageEvent<DecodeRequest>) => void,
  ) => void;
  postMessage: (message: DecodeResponse, transfer?: Transferable[]) => void;
};

scope.addEventListener("message", ({ data: { bytes, id } }) => {
  try {
    const chunks = decodeRecord(bytes);
    const buffers = chunks.flatMap((chunk) => [
      chunk.azimuths.buffer,
      ...Object.values(chunk.moments).map((moment) => moment.codes.buffer),
    ]);
    scope.postMessage({ chunks, id }, buffers);
  } catch (error) {
    scope.postMessage({ error: String(error), id });
  }
});
