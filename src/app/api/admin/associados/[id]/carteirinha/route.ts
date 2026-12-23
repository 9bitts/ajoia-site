import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { cardFileStem, cardGaps } from "@/lib/associate-card";
import { renderCardFace, renderCardPdf } from "@/lib/associate-card-render";
import { readAssociateFile } from "@/lib/associate-files";
import { prisma } from "@/lib/db";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  const { id } = await context.params;
  const row = await prisma.associateApplication.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      cancelled: true,
      registrationNumber: true,
      professionalName: true,
      fullName: true,
      category: true,
      profession: true,
      cpf: true,
      nationality: true,
      birthDate: true,
      parentage: true,
      professionalRegistry: true,
      registryEntity: true,
      photoCardKey: true,
    },
  });
  if (!row || row.status !== "RECEIVED" || row.cancelled) {
    return NextResponse.json({ error: "Cadastro não encontrado." }, { status: 404 });
  }

  const gaps = cardGaps(row);
  if (gaps.length) {
    return NextResponse.json({ error: "Faltam dados para a carteirinha.", gaps }, { status: 409 });
  }

  const photo = await readAssociateFile(row.photoCardKey);
  if (!photo) {
    return NextResponse.json(
      { error: "Faltam dados para a carteirinha.", gaps: [{ key: "photoCard", label: "Foto 3x4" }] },
      { status: 409 },
    );
  }

  const side = new URL(req.url).searchParams.get("lado");
  if (side === "frente" || side === "verso") {
    const png = await renderCardFace(row, photo.bytes, side);
    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store",
      },
    });
  }

  const pdf = await renderCardPdf(row, photo.bytes);
  const filename = `${cardFileStem(row.registrationNumber, row.professionalName)}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
