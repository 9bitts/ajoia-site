import { NextResponse } from "next/server";
import { runIntake } from "@/lib/intake";
import { requireAdmin } from "@/lib/social/guard";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await params;
  const result = await runIntake(id);
  if (result.error === "Coleta não encontrada.") {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }
  return NextResponse.json(result);
}
