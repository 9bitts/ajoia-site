import { PersonCard } from "@/components/PersonCard";
import { Newsletter } from "@/components/Newsletter";
import { getColumnists } from "@/lib/articles";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Colunistas",
  description:
    "Conheça os jornalistas e colunistas da Ajoia Brasil — associação de jornalistas independentes e afiliados.",
  path: "/colunistas",
});

export const dynamic = "force-dynamic";

export default async function ColumnistsPage() {
  const columnists = await getColumnists();

  return (
    <>
    <div className="mx-auto max-w-content px-5 py-12 md:py-16">
      <header className="max-w-2xl">
        <p className="kicker">Redação</p>
        <h1 className="mt-2 font-display text-4xl text-[var(--text)] md:text-5xl">
          Colunistas
        </h1>
        <p className="mt-4 max-w-2xl font-serif text-lg leading-relaxed text-mist-muted">
          Profissionais de todo o País — e representações no exterior — unidos
          pelo compromisso com os fatos, a ética e a liberdade de expressão.
        </p>
      </header>

      <div className="person-grid person-grid-3 mt-12">
        {columnists.map((columnist) => (
          <PersonCard key={columnist.slug} columnist={columnist} />
        ))}
      </div>
    </div>
    <Newsletter />
    </>
  );
}
