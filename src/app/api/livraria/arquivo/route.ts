import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";
import { requireStoreStaff } from "@/lib/store-access";
import { savePrivateStoreFile } from "@/lib/store-file";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const { session, error } = await requireStoreStaff();
  if (error || !session) return error;

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Arquivo obrigatório." }, { status: 400 });
  const saved = await savePrivateStoreFile(file);
  if ("error" in saved) return NextResponse.json({ error: saved.error }, { status: 400 });

  await recordAudit({
    action: "store.file.upload",
    actorId: session.user.id,
    actorEmail: session.user.email,
    targetType: "storeFile",
    targetId: saved.key,
    detail: file.name.slice(0, 120),
    ip: clientIp(req),
  });
  return NextResponse.json({ key: saved.key });
}
