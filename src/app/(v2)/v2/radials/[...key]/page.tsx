import React from "react";
import { fetchNexradRadialsStream } from "#/app/(v2)/v2/fetch-nexrad-radials-stream";
import { ElevationChart } from "./elevation-chart";

export default async function NexradRadialsPage(
  props: PageProps<"/v2/radials/[...key]">,
) {
  return (
    <div>
      <h2>Nexrad File</h2>
      <React.Suspense name="NexradFile">
        <NexradFile params={props.params} />
      </React.Suspense>
    </div>
  );
}
export type NexradRadialsPage = typeof NexradRadialsPage;

async function NexradFile(props: { params: Promise<{ key: string[] }> }) {
  const { key } = await props.params;

  const fileKey = key.join("/");

  return (
    <div className="w-[calc(100dvw-2rem)] max-w-3xl space-y-3">
      <div className="font-mono text-xs wrap-anywhere text-muted-foreground">
        {fileKey}
      </div>
      <React.Suspense fallback={<ElevationChart />}>
        <ElevationChart />
      </React.Suspense>
    </div>
  );
}
