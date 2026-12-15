import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { readAssociateFile, type AssociateFileSlot } from "@/lib/associate-files";
import { prisma } from "@/lib/db";

const slots = new Set<AssociateFileSlot>(["carteira", "coluna", "documento", "registro"]);

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  const tipo = new URL(req.url).searchParams.get("tipo") || "";
  if (!slots.has(tipo as AssociateFileSlot)) {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }

  const { id } = await context.params;
  const application = await prisma.associateApplication.findUnique({
    where: { id },
    select: {
      photoCardKey: true,
      photoColumnKey: true,
      identityDocumentKey: true,
      registryDocumentKey: true,
    },
  });
  if (!application) return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });

  const key =
    tipo === "carteira"
      ? application.photoCardKey
      : tipo === "coluna"
        ? application.photoColumnKey
        : tipo === "documento"
          ? application.identityDocumentKey
          : application.registryDocumentKey;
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
