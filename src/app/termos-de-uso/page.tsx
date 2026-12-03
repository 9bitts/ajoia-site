import Link from "next/link";
import { siteConfig } from "@/data/site";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Termos de uso",
  description:
    "Condições de uso do portal da Ajoia Brasil, propriedade intelectual e conformidade com a Lei Geral de Proteção de Dados.",
  path: "/termos-de-uso",
});

export default function TermosDeUsoPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Institucional</p>
      <h1 className="mt-2 font-display text-4xl text-[var(--text)] md:text-5xl">Termos de uso</h1>
      <div className="prose-ajoia mt-10 max-w-none">
        <p>
          A {siteConfig.name} — {siteConfig.tagline} — segue rigorosamente a Lei nº 13.709/2018, a
          Lei Geral de Proteção de Dados Pessoais.
        </p>
        <p>
          O conteúdo presente neste site, incluindo textos, imagens, vídeos, logotipos, marcas e
          quaisquer outros materiais, é protegido por leis de propriedade intelectual e pertence à{" "}
          {siteConfig.name} ou a terceiros que autorizaram seu uso. Fica proibida a reprodução,
          distribuição ou qualquer uso não autorizado do conteúdo presente no site.
        </p>
        <p>
          Toda e qualquer ação promovida pelo site será em cumprimento do estabelecido pelo
          Regimento Interno da {siteConfig.name}.
        </p>
        <p>
          O tratamento de dados pessoais está descrito na{" "}
          <Link href="/privacidade">política de privacidade</Link>.
        </p>
      </div>
    </div>
  );
}
