import { NextResponse } from "next/server";
import { syncSearchConsole } from "@/lib/search-console";
import { requireAdmin } from "@/lib/social/guard";

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const result = await syncSearchConsole();
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
