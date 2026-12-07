import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { siteOrigin } from "@/lib/intake";
import { requireAdmin } from "@/lib/social/guard";

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  siteUrl: z.string().trim().min(8).max(300),
  authorId: z.string().trim().min(1).max(40),
  enabled: z.boolean().optional(),
});

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (!gate.ok) return gate.response;

  const json = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Informe o nome, o link e o colunista." }, { status: 400 });
  }

  const origin = siteOrigin(parsed.data.siteUrl);
  if (!origin) {
    return NextResponse.json({ error: "O link precisa começar com http:// ou https://." }, { status: 400 });
  }

  const author = await prisma.user.findFirst({
    where: { id: parsed.data.authorId, role: "COLUMNIST", active: true },
    select: { id: true },
  });
  if (!author) {
    return NextResponse.json({ error: "Escolha um colunista ativo." }, { status: 400 });
  }

  const count = await prisma.articleIntake.count();
  if (count >= 40) {
    return NextResponse.json({ error: "O painel já tem 40 coletas." }, { status: 400 });
  }

  try {
    const intake = await prisma.articleIntake.create({
      data: {
        name: parsed.data.name,
        siteUrl: parsed.data.siteUrl,
        origin,
        authorId: author.id,
        enabled: Boolean(parsed.data.enabled),
      },
    });
    return NextResponse.json({ intake }, { status: 201 });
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
