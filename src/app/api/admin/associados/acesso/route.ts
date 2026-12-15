import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  associateDeskPasswordOk,
  clearAssociateDeskCookie,
  setAssociateDeskCookie,
} from "@/lib/associate-gate";
import { isRateLimited } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

async function admin() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") return null;
  return session.user;
}

export async function POST(req: Request) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const user = await admin();
  if (!user) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  if (await isRateLimited(`associate-desk:${user.id}`, 8, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Muitas tentativas. Espere alguns minutos." }, { status: 429 });
  }

  const json = await req.json().catch(() => null);
  const password = String(json?.password || "");
  if (!(await associateDeskPasswordOk(password))) {
    return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
  }
  const saved = await setAssociateDeskCookie(user.id);
  if (!saved) {
    return NextResponse.json({ error: "Não foi possível abrir as fichas." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const user = await admin();
  if (!user) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  await clearAssociateDeskCookie();
  return NextResponse.json({ ok: true });
}
