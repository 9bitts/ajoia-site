import { NextResponse } from "next/server";
import { clientIp } from "@/lib/rate-limit";
import {
  midiakitCredentialsOk,
  midiakitLimited,
  setMidiakitCookie,
} from "@/lib/midiakit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = clientIp(request);
  if (midiakitLimited(ip)) {
    return NextResponse.json(
      { error: "Muitas tentativas. Espere alguns minutos." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!(await midiakitCredentialsOk(email, password))) {
    return NextResponse.json({ error: "Usuário ou senha inválidos." }, { status: 401 });
  }

  const saved = await setMidiakitCookie();
  if (!saved) {
    return NextResponse.json({ error: "Acesso indisponível no momento." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
