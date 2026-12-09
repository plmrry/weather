import { NexradFile, NexradFileShell } from "../nexrad-file-viewer";

export default function NexradRadialsPage(
  props: PageProps<"/v2/radials/[...key]">,
) {
  return (
    <NexradFileShell>
      <RadialsFile params={props.params} />
    </NexradFileShell>
  );
}
export type NexradRadialsPage = typeof NexradRadialsPage;

async function RadialsFile(props: { params: Promise<{ key: string[] }> }) {
  const { key } = await props.params;
  return <NexradFile fileKey={key.join("/")} />;
}
