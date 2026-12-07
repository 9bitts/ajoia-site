import { NextResponse } from "next/server";
import { runDueIntakes } from "@/lib/intake";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = req.headers.get("authorization") || "";
  return header === `Bearer ${secret}`;
}

export async function POST(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  await runDueIntakes();
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  return POST(req);
}
