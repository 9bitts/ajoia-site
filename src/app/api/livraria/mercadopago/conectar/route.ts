import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { mercadoPagoApp } from "@/lib/mercadopago";
import { mercadoPagoAuthorizationUrl } from "@/lib/mercadopago-oauth";
import { requireStoreStaff } from "@/lib/store-access";

export async function GET(req: Request) {
  const { error } = await requireStoreStaff();
  const back = new URL("/admin/livraria/autores", req.url);
  if (error) {
    const login = new URL("/admin/login", req.url);
    login.searchParams.set("callbackUrl", "/admin/livraria/autores");
    return NextResponse.redirect(login);
  }
  if (!mercadoPagoApp().ready) {
    back.searchParams.set("mp", "sem-chave");
    return NextResponse.redirect(back);
  }
  const authorId = new URL(req.url).searchParams.get("author") || "";
  const author = await prisma.storeAuthor.findUnique({ where: { id: authorId }, select: { id: true } });
  if (!author) {
    back.searchParams.set("mp", "erro");
    return NextResponse.redirect(back);
  }
  const state = randomBytes(24).toString("hex");
  await prisma.storeAuthor.update({
    where: { id: author.id },
    data: { mpOauthState: state, mpOauthStateAt: new Date() },
  });
  return NextResponse.redirect(mercadoPagoAuthorizationUrl(state));
}
