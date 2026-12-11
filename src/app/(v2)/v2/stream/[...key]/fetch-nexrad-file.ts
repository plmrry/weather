import React from "react";

export const fetchNexradFile = React.cache(async function fetchNexradFile({
  fileKey,
}: {
  fileKey: string;
}): Promise<Response> {
  const url = new URL(
    fileKey,
    "https://unidata-nexrad-level2.s3.amazonaws.com/",
  );

  const request = new Request(url);

  const response = await fetch(request);

  return response;
});
export type fetchNexradFile = typeof fetchNexradFile;
