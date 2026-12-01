export async function fetchNexradFile(key: string, signal?: AbortSignal) {
  const url = new URL(key, "https://unidata-nexrad-level2.s3.amazonaws.com/");
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) throw new Error(`S3 returned ${response.status}`);

  const bytes = new Uint8Array(await response.arrayBuffer());
  return bytes;
}
export type fetchNexradFile = typeof fetchNexradFile;
