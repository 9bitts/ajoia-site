import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { exchangeMercadoPagoCode } from "@/lib/mercadopago-oauth";
import { sealSecret } from "@/lib/mp-seal";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = new URL("/admin/livraria/autores", req.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || !state || url.searchParams.get("error")) {
    back.searchParams.set("mp", "recusado");
    return NextResponse.redirect(back);
  }

  const author = await prisma.storeAuthor.findFirst({
    where: { mpOauthState: state },
    select: { id: true, name: true, mpOauthStateAt: true },
  });
  const age = author?.mpOauthStateAt ? Date.now() - author.mpOauthStateAt.getTime() : Number.POSITIVE_INFINITY;
  if (!author || age > 15 * 60 * 1000) {
    back.searchParams.set("mp", "expirado");
    return NextResponse.redirect(back);
  }

  const tokens = await exchangeMercadoPagoCode(code);
  if ("error" in tokens) {
    await prisma.storeAuthor.update({
      where: { id: author.id },
      data: { mpOauthState: "", mpOauthStateAt: null },
    });
    back.searchParams.set("mp", tokens.error.includes("teste") ? "teste" : "erro");
    return NextResponse.redirect(back);
  }

  await prisma.storeAuthor.update({
    where: { id: author.id },
    data: {
      mpAccessToken: sealSecret(tokens.accessToken),
      mpRefreshToken: sealSecret(tokens.refreshToken),
      mpTokenExpiresAt: tokens.expiresAt,
      mercadoPagoCollectorId: tokens.userId,
      mpOauthState: "",
      mpOauthStateAt: null,
    },
  });
  await recordAudit({
    action: "store.author.mercadopago",
    targetType: "storeAuthor",
    targetId: author.id,
    detail: author.name,
    ip: clientIp(req),
  });
  back.searchParams.set("mp", "ligado");
  return NextResponse.redirect(back);
}
