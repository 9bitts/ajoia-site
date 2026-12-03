import { InfoTabs } from "@/components/InfoTabs";
import { siteConfig } from "@/data/site";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Quem Somos",
  description:
    "A Ajoia Brasil reúne jornalistas de treze estados e do Distrito Federal, com representações nos Estados Unidos e na Inglaterra.",
  path: "/quem-somos",
});

const founders = [
  "Alexandre Siqueira",
  "Arilda Costa McClive",
  "Bosco Foz",
  "Carlos Mendes (In Memoriam)",
  "César Wagner",
  "Cristina Graeml",
  "Edy Fernandes",
  "Fernando de Almeida",
  "João Euclides",
  "Jorge Bessa",
  "Jorge Serrão",
  "José Aparecido Ribeiro",
  "José Carlos Bernardi",
  "José Carlos Bortoloti",
  "José Tolentino",
  "Juan Carlos",
  "Jussara Ribeiro",
  "Lena Brandão",
  "Luis Góes",
  "Luís Otávio Pires",
  "Luiz Carlos Belém",
  "Mário Filho",
  "Mário Plaka",
  "Murilo Badaró",
  "Neimar Fernandes",
  "Ray Cunha",
  "Stael Gontijo",
  "Walter Navarro",
  "Willian Saliba",
];

const board = [
  ["Presidente", "José Aparecido Ribeiro"],
  ["Vice-Presidente", "Alexandre Pinto Siqueira"],
  ["1º Vice-Presidente", "Raimundo Pereira Cunha"],
  ["Secretário-Geral", "Neimar Fernandes Lopes"],
  ["Diretora-Tesoureira", "Jussara Aparecida Ribeiro"],
];

type Council =
  | { title: string; rows: [string, string][]; names?: undefined }
  | { title: string; names: string[]; rows?: undefined };

const councils: Council[] = [
  {
    title: "Conselho Consultivo",
    rows: [["Presidente", "Antônio Willian Saliba"]],
  },
  {
    title: "Conselho Fiscal",
    names: ["Juan Carlos Sainz Perez", "Arilda da Costa McClive", "Daniel Ataíde da Silva — Dan Berg"],
  },
  {
    title: "Conselho de Ética",
    names: [
      "Luís Otávio de Vasconcellos Pires",
      "Walter Paraíso Ribeiro de Navarro Filho",
      "João Bosco de Oliveira Melo",
    ],
  },
];

export default function QuemSomosPage() {
  return (
    <div className="mx-auto max-w-content px-5 py-12 md:py-16">
      <header className="max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Institucional</p>
        <h1 className="mt-2 font-display text-4xl text-[var(--text)] md:text-5xl">Quem somos</h1>
        <p className="mt-5 text-lg leading-relaxed text-mist-muted">
          A {siteConfig.name} — {siteConfig.tagline} —, com sede em {siteConfig.city}, reúne
          profissionais de treze estados e o Distrito Federal, com representações nos Estados Unidos
          e na Inglaterra.
        </p>
      </header>

      <InfoTabs
        label="Quem somos"
        tabs={[
          {
            id: "ajoia",
            label: "A AJOIA Brasil",
            panel: (
              <div className="max-w-3xl">
                <h2 className="font-display text-3xl text-[var(--text)]">Um posicionamento claro</h2>
                <div className="prose-ajoia mt-6 max-w-none">
                  <p>
                    Mais do que uma entidade representativa, a Ajoia Brasil surge como posicionamento:
                    um contraponto à superficialidade, à contaminação ideológica e à perda de rigor que
                    fragilizam a prática jornalística contemporânea.
                  </p>
                  <p>
                    Inspirada pelo legado de nomes como José Roberto Guzzo, a associação defende a
                    deontologia do jornalismo com responsabilidade, independência e rigor técnico. Em
                    tempos de ruído informacional, aposta na clareza.
                  </p>
                </div>
              </div>
            ),
          },
          {
            id: "fundadores",
            label: "Fundadores",
            panel: (
              <div>
                <h2 className="font-display text-3xl text-[var(--text)]">Fundadores</h2>
                <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
                  {founders.map((name) => (
                    <li
                      key={name}
                      className="border-b border-[var(--line)] py-3 text-base text-[var(--text)]"
                    >
                      {name}
                    </li>
                  ))}
                </ul>
              </div>
            ),
          },
          {
            id: "diretoria",
            label: "Diretoria Executiva",
            panel: (
              <div className="max-w-3xl">
                <h2 className="font-display text-3xl text-[var(--text)]">Diretoria Executiva</h2>
                <dl className="mt-8">
                  {board.map(([role, name]) => (
                    <div key={role} className="border-b border-[var(--line)] py-5">
                      <dt className="text-[11px] uppercase tracking-[0.2em] text-mist-dim">{role}</dt>
                      <dd className="mt-2 text-lg text-[var(--text)]">{name}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ),
          },
          {
            id: "conselhos",
            label: "Conselhos",
            panel: (
              <div className="grid gap-12 lg:grid-cols-3">
                {councils.map((council) => (
                  <section key={council.title}>
                    <h2 className="font-display text-2xl text-[var(--text)]">{council.title}</h2>
                    {council.rows ? (
                      <dl className="mt-6">
                        {council.rows.map(([role, name]) => (
                          <div key={role}>
                            <dt className="text-[11px] uppercase tracking-[0.2em] text-mist-dim">
                              {role}
                            </dt>
                            <dd className="mt-2 text-lg text-[var(--text)]">{name}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <ul className="mt-6 space-y-3">
                        {council.names.map((name) => (
                          <li key={name} className="text-lg leading-snug text-[var(--text)]">
                            {name}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
