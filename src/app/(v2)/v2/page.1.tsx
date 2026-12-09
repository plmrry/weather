import React from "react";
import {
  fetchNexradFileStreamAction,
  fetchNexradListStreamAction,
} from "./actions";
import { NexradFileClient } from "../../../../.archive/nexrad-file-client.1";

export default async function Version2(props: {
  params: Promise<{ key?: string[] }>;
}) {
  return (
    <React.Suspense name="NexradList">
      <NexradList params={props.params} />
    </React.Suspense>
  );
}

async function NexradList(props: { params: Promise<{ key?: string[] }> }) {
  // const nexradListStream = await fetchNexradListStreamAction();

  return (
    <div>
      <h2>Nexrad List</h2>
      {/* <div className="h-60 overflow-y-scroll rounded-lg border border-amber-500 p-6">
        <ul className="grid w-[50dvw] grid-cols-4 gap-y-6 text-xs">
          <NexradListClient stream={nexradListStream as any} />
        </ul>
      </div> */}
      <h2>Nexrad File</h2>
      <React.Suspense name="NexradFile">
        <NexradFileClient />
      </React.Suspense>
    </div>
  );
}
