import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { fetchNexradRadialsStream } from "#/app/(v2)/v2/fetch-nexrad-radials-stream";

export async function GET(
  _: NextRequest,
  { params }: RouteContext<"/v2/stream/[...key]">,
) {
  const { key } = await params;

  const fileKey = key.join("/");

  const streamPromise = fetchNexradRadialsStream({
    fileKey,
  });

  const stream = await streamPromise;

  return new NextResponse(stream as any);
}
