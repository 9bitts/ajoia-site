import Link from "next/link";
import { PersonCard } from "@/components/PersonCard";
import { getColumnists } from "@/lib/articles";

export async function ColumnistRail() {
  const all = await getColumnists();
  const featured = all.filter((c) => c.featured).slice(0, 4);
  const list = featured.length > 0 ? featured : all.slice(0, 4);
  if (list.length === 0) return null;

  return (
    <section className="border-y border-[var(--line)] bg-[var(--bg-soft)] py-12">
      <div className="mx-auto max-w-content px-4 sm:px-5">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 className="border-b-2 border-gold pb-1 font-display text-3xl text-[var(--text)] md:text-4xl">
            Colunistas
          </h2>
          <Link
            href="/colunistas"
            className="inline-flex min-h-11 items-center text-xs font-bold uppercase tracking-[0.14em] text-gold"
          >
            Todos →
          </Link>
        </div>

        <div className="person-grid person-grid-4">
          {list.map((columnist) => (
            <PersonCard key={columnist.slug} columnist={columnist} compact />
          ))}
        </div>
      </div>
    </section>
  );
}
