import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { portalInbox } from "@/lib/mail";
import { resendConfigured } from "@/lib/newsletter-list";
import { purgeExpiredPersonalData } from "@/lib/retention";

export const dynamic = "force-dynamic";

export default async function MessagesAdminPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  await purgeExpiredPersonalData().catch(() => undefined);
  const messages = await prisma.contactMessage.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="grid gap-12">
      <div>
        <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Administração</p>
        <h1 className="mt-2 font-display text-4xl text-white">Caixa</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist-muted">
          Mensagens de contato ficam nesta caixa.
          {resendConfigured()
            ? ` Uma cópia também segue para ${portalInbox()}.`
            : " A cópia por e-mail ainda não sai. Elas continuam só aqui."}{" "}
          A lista da newsletter está em{" "}
          <Link href="/admin/newsletter" className="text-gold">
            Newsletter
          </Link>
          .
        </p>
      </div>

      <section>
        <h2 className="font-display text-2xl text-white">Mensagens</h2>
        {messages.length === 0 ? (
          <p className="mt-4 text-sm text-mist-muted">Nenhuma mensagem ainda.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {messages.map((item) => (
              <li key={item.id} className="border border-white/10 px-4 py-4">
                <p className="text-sm text-white">{item.subject}</p>
                <p className="mt-1 text-xs text-mist-dim">
                  {item.name} · {item.email} ·{" "}
                  {item.createdAt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                </p>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-mist-muted">
                  {item.message}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

    </div>
  );
}
