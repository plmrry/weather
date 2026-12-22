import type { DecodeRequest, DecodeResponse } from "./decode.worker.ts";
import type { RadialChunk } from "./records.ts";
import type { Sweep } from "./volume.ts";
import { openScan } from "./archive.ts";
import { splitRecords } from "./records.ts";
import { Volume } from "./volume.ts";

type Pending = {
  reject: (error: Error) => void;
  resolve: (chunks: RadialChunk[]) => void;
};

/** Spreads records over a few workers so decoding never blocks the page. */
class DecoderPool {
  private nextId = 0;
  private readonly pending = new Map<number, Pending>();
  private readonly workers: Worker[];

  constructor() {
    const size = Math.min(4, Math.max(1, navigator.hardwareConcurrency - 1));
    this.workers = Array.from({ length: size }, () => {
      const worker = new Worker(
        new URL("./decode.worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
      worker.addEventListener(
        "message",
        ({ data }: MessageEvent<DecodeResponse>) => {
          const request = this.pending.get(data.id);
          this.pending.delete(data.id);
          if ("error" in data) request?.reject(new Error(data.error));
          else request?.resolve(data.chunks);
        },
      );
      worker.addEventListener("error", () => {
        for (const request of this.pending.values()) {
          request.reject(new Error("The radar decoder stopped working"));
        }
        this.pending.clear();
      });
      return worker;
    });
  }

  decode(bytes: Uint8Array<ArrayBuffer>) {
    const id = this.nextId++;
    const worker = this.workers[id % this.workers.length];
    return new Promise<RadialChunk[]>((resolve, reject) => {
      this.pending.set(id, { reject, resolve });
      const request: DecodeRequest = { bytes, id };
      worker.postMessage(request, [bytes.buffer]);
    });
  }
}

let pool: DecoderPool | undefined;
const maxWaiting = 4;

export type ScanProgress = {
  receivedBytes: number;
  totalBytes: number;
};

/**
 * Downloads and decodes a scan in the browser, straight from the archive.
 * `onSweep` runs in file order each time more radials land, lowest tilt first.
 */
export async function loadScan(
  key: string,
  options: {
    onSweep?: (sweep: Sweep, volume: Volume, progress: ScanProgress) => void;
    signal: AbortSignal;
    /** Return true to stop early, for example once the lowest tilt is in. */
    until?: (volume: Volume) => boolean;
  },
): Promise<Volume> {
  const { onSweep, signal, until } = options;
  pool ??= new DecoderPool();
  const decoder = pool;
  const volume = new Volume();
  const { size, stream } = await openScan(key, signal);

  let finished = false;
  let receivedBytes = 0;
  let waiting = 0;
  let failure: unknown;
  // Workers finish out of order; this chain puts the radials back in order.
  let applied: Promise<void> = Promise.resolve();

  for await (const record of splitRecords(stream)) {
    if (finished || failure) break;
    // The download outruns the decoder. When stopping early, don't queue far
    // past the end.
    if (until && waiting >= maxWaiting) await applied;
    if (finished || failure) break;
    waiting++;
    const compressedBytes = record.length;
    const decoding = decoder.decode(record);
    applied = Promise.all([decoding, applied]).then(
      ([chunks]) => {
        waiting--;
        if (finished || signal.aborted) return;
        receivedBytes += compressedBytes;
        for (const chunk of chunks) {
          const sweep = volume.add(chunk);
          onSweep?.(sweep, volume, { receivedBytes, totalBytes: size });
        }
        finished = until?.(volume) ?? false;
      },
      (error: unknown) => {
        failure ??= error;
      },
    );
  }

  await applied;
  signal.throwIfAborted();
  if (failure) throw failure;
  if (volume.sweeps.size === 0) throw new Error("This scan has no radials");
  return volume;
}
export type loadScan = typeof loadScan;
