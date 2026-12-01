import { NextResponse } from "next/server";
import { clearMidiakitCookie } from "@/lib/midiakit";

export const dynamic = "force-dynamic";

export async function POST() {
  await clearMidiakitCookie();
  return NextResponse.json({ ok: true });
}
