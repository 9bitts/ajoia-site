import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { associateDeskOpen } from "@/lib/associate-gate";
import { readAssociateFile, removeAssociateFile, saveAssociateSlot, type AssociateFileSlot } from "@/lib/associate-files";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { rejectCrossOrigin } from "@/lib/same-origin";

const slots = new Set<AssociateFileSlot>(["carteira", "coluna", "documento", "registro"]);

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }
  if (!(await associateDeskOpen(session.user.id))) {
    return NextResponse.json({ error: "Digite a senha de associados." }, { status: 401 });
  }

  const url = new URL(req.url);
  const tipo = url.searchParams.get("tipo") || "";
  const docId = url.searchParams.get("doc") || "";

  const { id } = await context.params;
  const application = await prisma.associateApplication.findUnique({
    where: { id },
    select: {
      photoCardKey: true,
      photoColumnKey: true,
      identityDocumentKey: true,
      registryDocumentKey: true,
      documents: { select: { id: true, key: true } },
    },
  });
  if (!application) return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });

  const fromDoc = docId ? application.documents.find((item) => item.id === docId)?.key : "";
  if (docId && !fromDoc) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  if (!docId && !slots.has(tipo as AssociateFileSlot)) {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }

  const key =
    fromDoc ||
    (tipo === "carteira"
      ? application.photoCardKey
      : tipo === "coluna"
        ? application.photoColumnKey
        : tipo === "documento"
          ? application.identityDocumentKey
          : application.registryDocumentKey);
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

async function deskAdmin() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") return null;
  if (!(await associateDeskOpen(session.user.id))) return null;
  return session.user;
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const user = await deskAdmin();
  if (!user) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  const { id } = await context.params;
  const existing = await prisma.associateApplication.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });

  const form = await req.formData();
  const tipo = String(form.get("tipo") || "documento");
  const upload = form.get("file");
  if (!(upload instanceof File)) return NextResponse.json({ error: "Envie o arquivo." }, { status: 400 });
  if (!slots.has(tipo as AssociateFileSlot)) {
    return NextResponse.json({ error: "Tipo de arquivo inválido." }, { status: 400 });
  }
  const saved = await saveAssociateSlot(tipo as AssociateFileSlot, upload);
  if ("error" in saved && saved.error) return NextResponse.json({ error: saved.error }, { status: 400 });
  if (!("key" in saved) || !saved.key) {
    return NextResponse.json({ error: "Não foi possível guardar o arquivo." }, { status: 400 });
  }

  if (tipo === "documento" || tipo === "registro") {
    const label = String(form.get("label") || (tipo === "registro" ? "Registro profissional" : "Documento"))
      .trim()
      .slice(0, 80) || "Documento";
    await prisma.associateDocument.create({ data: { applicationId: id, key: saved.key, label } });
    if (tipo === "registro") {
      await prisma.associateApplication.update({
        where: { id },
        data: { registryDocumentKey: saved.key },
      });
    }
  } else {
    const previous = tipo === "carteira" ? existing.photoCardKey : existing.photoColumnKey;
    await prisma.associateApplication.update({
      where: { id },
      data: tipo === "carteira" ? { photoCardKey: saved.key } : { photoColumnKey: saved.key },
    });
    if (previous) await removeAssociateFile(previous);
  }

  await recordAudit({
    action: "associate.file.add",
    actorId: user.id,
    actorEmail: user.email,
    targetType: "associateApplication",
    targetId: id,
    detail: tipo,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const origin = rejectCrossOrigin(req);
  if (origin) return origin;
  const user = await deskAdmin();
  if (!user) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  const { id } = await context.params;
  const docId = new URL(req.url).searchParams.get("doc") || "";
  const document = await prisma.associateDocument.findFirst({ where: { id: docId, applicationId: id } });
  if (!document) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  await prisma.associateDocument.delete({ where: { id: document.id } });
  await removeAssociateFile(document.key);
  const application = await prisma.associateApplication.findUnique({
    where: { id },
    select: { registryDocumentKey: true },
  });
  if (application?.registryDocumentKey === document.key) {
    await prisma.associateApplication.update({ where: { id }, data: { registryDocumentKey: "" } });
  }
  await recordAudit({
    action: "associate.file.remove",
    actorId: user.id,
    actorEmail: user.email,
    targetType: "associateApplication",
    targetId: id,
    detail: document.label,
    ip: clientIp(req),
  });
  return NextResponse.json({ ok: true });
}
