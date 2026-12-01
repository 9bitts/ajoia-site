import { prisma } from "@/lib/db";

export type AssignableColumnist = {
  id: string;
  name: string;
  roleLabel: string;
  approved: boolean;
};

export function listAssignableColumnists() {
  return prisma.user.findMany({
    where: { role: "COLUMNIST", active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, roleLabel: true, approved: true },
  });
}

export async function resolveArticleAuthor(input: {
  role: string;
  actorId: string;
  requestedAuthorId?: string;
  currentAuthorId?: string;
}): Promise<{ authorId: string } | { error: string; statusCode: number }> {
  if (input.role !== "ADMIN") {
    return { authorId: input.actorId };
  }

  const authorId = (input.requestedAuthorId || "").trim() || input.currentAuthorId || "";
  if (!authorId) {
    return { error: "Escolha o colunista.", statusCode: 400 };
  }
  if (input.currentAuthorId && authorId === input.currentAuthorId) {
    return { authorId };
  }

  const columnist = await prisma.user.findFirst({
    where: { id: authorId, role: "COLUMNIST", active: true },
    select: { id: true },
  });
  if (!columnist) {
    return { error: "Escolha um colunista ativo.", statusCode: 400 };
  }
  return { authorId: columnist.id };
}
