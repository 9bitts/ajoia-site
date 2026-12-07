import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { siteOrigin } from "@/lib/intake";
import { requireAdmin } from "@/lib/social/guard";

const patchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  siteUrl: z.string().trim().min(8).max(300).optional(),
  authorId: z.string().trim().min(1).max(40).optional(),
  enabled: z.boolean().optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await params;

  const json = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Não foi possível atualizar a coleta." }, { status: 400 });
  }

  const current = await prisma.articleIntake.findUnique({ where: { id } });
  if (!current) return NextResponse.json({ error: "Coleta não encontrada." }, { status: 404 });

  const data: {
    name?: string;
    siteUrl?: string;
    origin?: string;
    authorId?: string;
    enabled?: boolean;
    remoteUserId?: string;
  } = {};

  if (parsed.data.name) data.name = parsed.data.name;
  if (typeof parsed.data.enabled === "boolean") data.enabled = parsed.data.enabled;
  if (parsed.data.siteUrl) {
    const origin = siteOrigin(parsed.data.siteUrl);
    if (!origin) {
      return NextResponse.json({ error: "O link precisa começar com http:// ou https://." }, { status: 400 });
    }
    data.siteUrl = parsed.data.siteUrl;
    data.origin = origin;
    if (origin !== current.origin) data.remoteUserId = "";
  }
  if (parsed.data.authorId && parsed.data.authorId !== current.authorId) {
    const author = await prisma.user.findFirst({
      where: { id: parsed.data.authorId, role: "COLUMNIST", active: true },
      select: { id: true },
    });
    if (!author) {
      return NextResponse.json({ error: "Escolha um colunista ativo." }, { status: 400 });
    }
    data.authorId = author.id;
    data.remoteUserId = "";
  }

  try {
    const intake = await prisma.articleIntake.update({ where: { id }, data });
    return NextResponse.json({ intake });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "P2002") {
      return NextResponse.json(
        { error: "Esse site já está ligado a esse colunista." },
        { status: 400 }
      );
    }
    throw error;
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { id } = await params;
  await prisma.articleIntake.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
