import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { IntakeDesk } from "@/components/admin/IntakeDesk";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

function runLabel(date: Date | null) {
  if (!date) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function ColetasPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const [intakes, columnists] = await Promise.all([
    prisma.articleIntake.findMany({
      include: { author: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      where: { role: "COLUMNIST", active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Redação</p>
      <h1 className="mt-2 font-display text-4xl text-white">Coletas</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Cada linha liga o site de um colunista à fila de Pendências. Com a coleta
        ligada, o servidor busca sozinho, todo dia depois das 7h, o que entrou
        naquele site e deixa para o editor revisar. Nada é publicado sozinho.
      </p>
      <div className="mt-8">
        <IntakeDesk
          columnists={columnists}
          intakes={intakes.map((intake) => ({
            id: intake.id,
            name: intake.name,
            siteUrl: intake.siteUrl,
            authorId: intake.authorId,
            authorName: intake.author.name,
            enabled: intake.enabled,
            lastRunLabel: runLabel(intake.lastRunAt),
            lastImported: intake.lastImported,
            lastError: intake.lastError,
          }))}
        />
      </div>
    </div>
  );
}
