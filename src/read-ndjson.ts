async function* readNdjsonLines(body: ReadableStream<Uint8Array<ArrayBuffer>>) {
  let pending = "";

  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop() ?? "";

    if (lines.length > 0) yield lines;
  }

  if (pending) throw new Error("Incomplete NDJSON record.");
}

export async function* readNdjson(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
) {
  for await (const lines of readNdjsonLines(body)) {
    for (const line of lines) {
      yield JSON.parse(line) as unknown;
    }
  }
}
export type readNdjson = typeof readNdjson;

export async function* readNdjsonBatches(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
) {
  for await (const lines of readNdjsonLines(body)) {
    yield lines.map((line) => JSON.parse(line) as unknown);
  }
}
export type readNdjsonBatches = typeof readNdjsonBatches;
