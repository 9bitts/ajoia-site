import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AssociateCreateForm } from "@/components/admin/AssociateDesk";
import { AssociateGateForm } from "@/components/admin/AssociateGateForm";
import { associateDeskOpen } from "@/lib/associate-gate";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewAssociatePage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string }>;
}) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");
  if (!(await associateDeskOpen(session.user.id))) {
    return (
      <div>
        <h1 className="font-display text-4xl text-white">Nova ficha</h1>
        <AssociateGateForm />
      </div>
    );
  }

  return (
    <div>
      <Link href="/admin/associados" className="desk-back">
        ← Associados
      </Link>
      <h1 className="mt-4 font-display text-4xl text-white">Nova ficha</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-mist-muted">
        Use quando a diretoria lança o associado direto. O restante dos dados entra na ficha. Isso não cria colunista.
      </p>
      <NewAssociateBody userId={(await searchParams).user || ""} />
    </div>
  );
}

async function NewAssociateBody({ userId }: { userId: string }) {
  const account = userId
    ? await prisma.user.findFirst({
        where: { id: userId, role: "COLUMNIST", associateFile: null },
        select: { id: true, name: true, email: true },
      })
    : null;
  return (
    <AssociateCreateForm
      userId={account?.id || ""}
      fullName={account?.name || ""}
      professionalName={account?.name || ""}
      email={account?.email || ""}
    />
  );
}
