import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { readAssociateFile } from "@/lib/associate-files";
import { prisma } from "@/lib/db";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  const tipo = new URL(req.url).searchParams.get("tipo") || "";
  if (tipo !== "carteira" && tipo !== "coluna") {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }

  const { id } = await context.params;
  const application = await prisma.associateApplication.findUnique({
    where: { id },
    select: { photoCardKey: true, photoColumnKey: true },
  });
  if (!application) return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });

  const key = tipo === "carteira" ? application.photoCardKey : application.photoColumnKey;
  if (!key) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });

  const file = await readAssociateFile(key);
  if (!file) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });

  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `inline; filename="${file.downloadName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
