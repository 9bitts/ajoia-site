import { NextResponse } from "next/server";
import { midiakitOpen, readMidiakitPage } from "@/lib/midiakit";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ n: string }> }
) {
  if (!(await midiakitOpen())) {
    return new NextResponse(null, { status: 401 });
  }

  const { n } = await context.params;
  const page = Number(n);
  const bytes = await readMidiakitPage(page);
  if (!bytes) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
