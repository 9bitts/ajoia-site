import Link from "next/link";
import { prisma } from "@/lib/db";
import { sendPortalMail } from "@/lib/mail";
import { addConfirmedSubscriber } from "@/lib/newsletter-list";
import { pageMetadata } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site-url";
import { siteConfig } from "@/data/site";

export const metadata = {
  ...pageMetadata({
    title: "Confirmar newsletter",
    description: "Confirmação de inscrição na newsletter da Ajoia Brasil.",
    path: "/newsletter/confirmar",
  }),
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ token?: string }> };

export default async function ConfirmNewsletterPage({ searchParams }: Props) {
  const token = (await searchParams).token?.trim();
  const subscriber = token
    ? await prisma.newsletterSubscriber.findUnique({ where: { confirmToken: token } })
    : null;

  let ok = false;
  if (subscriber && !subscriber.confirmed) {
    await prisma.newsletterSubscriber.update({
      where: { id: subscriber.id },
      data: { confirmed: true, confirmedAt: new Date() },
    });
    ok = true;
    void sendPortalMail({
      subject: "[Newsletter] inscrição confirmada",
      text: `${subscriber.email} confirmou a newsletter da ${siteConfig.name}.`,
    });
  } else if (subscriber?.confirmed) {
    ok = true;
  }

  if (ok && subscriber) {
    await addConfirmedSubscriber(subscriber.email);
  }

  const leave = subscriber?.unsubToken
    ? absoluteUrl(`/newsletter/sair?token=${subscriber.unsubToken}`)
    : null;

  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      {ok ? (
        <>
          <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Newsletter</p>
          <h1 className="mt-3 font-display text-4xl text-white md:text-5xl">
            Bem-vindo à família Ajoia
          </h1>
          <div className="mt-6 space-y-4 text-base leading-relaxed text-mist-muted">
            <p>Sua inscrição está confirmada.</p>
            <p>
              Agora você faz parte de quem acompanha o Brasil de perto. Política, cidade, opinião
              e o essencial de cada dia chegam sem ruído, com rigor e com o compromisso de contar
              o que importa.
            </p>
            <p>
              As melhores notícias do país, escolhidas por uma redação independente. Que bom ter
              você com a gente.
            </p>
          </div>
          {leave && (
            <p className="mt-8 text-sm text-mist-muted">
              Se um dia quiser sair, use{" "}
              <Link href={leave} className="text-mist hover:text-white">
                este link
              </Link>
              .
            </p>
          )}
        </>
      ) : (
        <>
          <h1 className="font-display text-4xl text-white">Newsletter</h1>
          <p className="mt-4 text-sm leading-relaxed text-mist-muted">
            Este link não confirma mais. Peça uma nova inscrição no site e abra o e-mail mais
            recente.
          </p>
        </>
      )}
    </div>
  );
}
