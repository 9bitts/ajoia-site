import { InfoTabs } from "@/components/InfoTabs";
import { siteConfig } from "@/data/site";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Expediente",
  description: "Dados, redação, tecnologia e representantes estaduais da Ajoia Brasil.",
  path: "/expediente",
});

const facts = [
  { label: "Veículo", value: "AJOIA Brasil" },
  { label: "Natureza", value: siteConfig.tagline },
  { label: "Sede", value: "Belo Horizonte/MG" },
  { label: "Fundação", value: siteConfig.foundedLabel },
  { label: "CNPJ", value: siteConfig.cnpj },
];

const newsroom = [
  { label: "Editor-chefe", value: "Luís Otávio de Vasconcelos Pires" },
  { label: "Editor-assistente", value: "Alexandre Siqueira — interino" },
  { label: "Diretoria de Tecnologia", value: "Juan Carlos Sainz Perez e Diego Albs" },
];

const states = [
  { label: "Rio Grande do Sul", value: "Profe Borto" },
  { label: "Brasília", value: "Ray Cunha" },
  { label: "São Paulo", value: "Dan Berg" },
];

function FactList({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="max-w-3xl">
      {rows.map((row) => (
        <div key={row.label} className="border-b border-[var(--line)] py-5">
          <dt className="text-[11px] uppercase tracking-[0.2em] text-mist-dim">{row.label}</dt>
          <dd className="mt-2 text-lg text-[var(--text)]">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function ExpedientePage() {
  return (
    <div className="mx-auto max-w-content px-5 py-12 md:py-16">
      <header className="max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Institucional</p>
        <h1 className="mt-2 font-display text-4xl text-[var(--text)] md:text-5xl">Expediente</h1>
      </header>

      <InfoTabs
        label="Expediente"
        tabs={[
          {
            id: "dados",
            label: "Dados",
            panel: <FactList rows={facts} />,
          },
          {
            id: "redacao",
            label: "Redação e TI",
            panel: <FactList rows={newsroom} />,
          },
          {
            id: "colunistas",
            label: "Colunistas",
            href: "/colunistas",
          },
          {
            id: "representantes",
            label: "Representantes estaduais",
            panel: <FactList rows={states} />,
          },
        ]}
      />
    </div>
  );
}
