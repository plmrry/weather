import { notFound } from "next/navigation";
import {
  NexradFile,
  NexradFileShell,
} from "#/app/(v2)/v2/radials/nexrad-file-viewer";

export default function StationRadialsPage(
  props: PageProps<"/v2/station/[code]/radials/[...fileKey]">,
) {
  return (
    <NexradFileShell>
      <StationNexradFile params={props.params} />
    </NexradFileShell>
  );
}
export type StationRadialsPage = typeof StationRadialsPage;

async function StationNexradFile(props: {
  params: Promise<{ code: string; fileKey: string[] }>;
}) {
  const { code, fileKey } = await props.params;
  if (fileKey[3]?.toUpperCase() !== code.toUpperCase()) notFound();

  return <NexradFile fileKey={fileKey.join("/")} />;
}
