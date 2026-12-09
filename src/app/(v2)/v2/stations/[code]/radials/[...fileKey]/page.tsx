import { notFound } from "next/navigation";
import React from "react";
import { NexradFile, NexradFileShell } from "./nexrad-file-viewer";

export default function StationRadialsPage(
  props: PageProps<"/v2/stations/[code]/radials/[...fileKey]">,
) {
  return (
    <div className="w-full max-w-3xl">
      <React.Suspense
        fallback={<NexradFileShell>{null}</NexradFileShell>}
        name="StationNexradFile"
      >
        <StationNexradFile params={props.params} />
      </React.Suspense>
    </div>
  );
}
export type StationRadialsPage = typeof StationRadialsPage;

async function StationNexradFile(props: {
  params: Promise<{ code: string; fileKey: string[] }>;
}) {
  const { code, fileKey } = await props.params;
  const stationCode = code.toUpperCase();
  const fileName = fileKey.at(-1);
  if (!fileName || fileKey[3]?.toUpperCase() !== stationCode) notFound();

  return (
    <>
      <NexradFileShell>
        <NexradFile fileKey={fileKey.join("/")} />
      </NexradFileShell>
      <div>what</div>
    </>
  );
}
