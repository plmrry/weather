"use server";
import { ReadableStream } from "node:stream/web";
import { XMLParser } from "fast-xml-parser";
import Level2Radar from "nexrad-level-2-data";
import { io } from "next/cache";

const parser = new XMLParser({
  isArray: (name) => name === "Contents",
  parseTagValue: false,
});

export async function fetchNexradListStreamAction() {
  await io();

  const generator = async function* () {
    const dateString = `2026/12/07`;

    const stationId = "KOKX";

    const url = new URL("https://unidata-nexrad-level2.s3.amazonaws.com/");

    url.search = new URLSearchParams({
      delimiter: "/",
      "list-type": "2",
      prefix: `${dateString}/${stationId}/`,
    }).toString();

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to fetch NEXRAD list: ${response.status}`);
    }

    const xmlString = await response.text();

    const parsed = parser.parse(xmlString);

    const contents = parsed.ListBucketResult.Contents;

    for (const key of contents) {
      yield key;
    }
  };

  const stream = ReadableStream.from(generator());

  return stream;
}

export async function fetchNexradFileStreamAction(key?: string) {
  if (!key) return undefined;

  await io();

  const url = new URL(`https://unidata-nexrad-level2.s3.amazonaws.com/${key}`);

  console.log(url.toString())

  const response = await fetch(url);

  const bytes = new Uint8Array(await response.arrayBuffer());

  // const radarData = new Level2Radar(bytes);

  // return radarData;

  // console.log("rar", radarData);

  return "yooo";

  // const generator = async function* () {
  //   const url = new URL(
  //     `https://unidata-nexrad-level2.s3.amazonaws.com/${key}`,
  //   );

  //   const response = await fetch(url);

  //   const bytes = new Uint8Array(await response.arrayBuffer());

  //   const radarData = new Level2Radar(bytes);

  //   // if (!response.ok) {
  //   //   throw new Error(`Failed to fetch NEXRAD file: ${response.status}`);
  //   // }

  //   // const xmlString = await response.text();

  //   // const parsed = parser.parse(xmlString);

  //   // console.log(parsed);

  //   // const contents = parsed.ListBucketResult.Contents;

  //   for (const _key of []) {
  //     yield "radar";
  //     // yield key;
  //   }
  // };

  // const stream = ReadableStream.from(generator());

  // return stream;
}
