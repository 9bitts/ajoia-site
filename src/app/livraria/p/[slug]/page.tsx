import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCartButton, SacolaLink } from "@/components/store/AddToCartButton";
import { JsonLd } from "@/components/JsonLd";
import { absoluteUrl } from "@/lib/site-url";
import { bindingLabel, formatCents, formatLabel, kindLabel, stockLabel } from "@/lib/store-format";
import { formatsOf, physicalPrice, promoActive } from "@/lib/store-price";
import { unitsAvailable } from "@/lib/store-checkout";
import { getPublishedBySlug } from "@/lib/store";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getPublishedBySlug((await params).slug);
  if (!item) return { title: "Livraria" };
  const description = item.synopsis || item.name;
  return {
    title: item.name,
    description,
    alternates: { canonical: `/livraria/p/${item.slug}` },
    openGraph: {
      title: item.name,
      description,
      url: `/livraria/p/${item.slug}`,
      type: "website",
      images: item.coverUrl ? [{ url: item.coverUrl, alt: item.coverAlt || item.name }] : undefined,
    },
  };
}

export default async function ItemPage({ params }: Props) {
  const item = await getPublishedBySlug((await params).slug);
  if (!item) notFound();

  const facts = [
    item.author ? ["Associado", `${item.author.name}${item.author.state ? ` · ${item.author.state}` : ""}`] : null,
    item.kind === "LIVRO" || item.authors ? ["Crédito", item.authors] : null,
    item.publisher ? ["Editora", item.publisher] : null,
    item.edition ? ["Edição", item.edition] : null,
    item.year ? ["Ano", String(item.year)] : null,
    item.pages ? ["Páginas", String(item.pages)] : null,
    item.runtimeMinutes ? ["Duração", `${item.runtimeMinutes} min`] : null,
    item.language ? ["Idioma", item.language] : null,
    item.binding ? ["Capa", bindingLabel[item.binding]] : null,
    item.isbn13 ? ["ISBN", item.isbn13] : null,
    item.libraryRecord ? ["Biblioteca Nacional", item.libraryRecord] : null,
    item.weightGrams ? ["Peso", `${item.weightGrams} g`] : null,
    item.widthCm && item.heightCm ? ["Medidas", `${item.heightCm} × ${item.widthCm} × ${item.depthCm} cm`] : null,
    ["Formato", item.format === "AMBOS" ? "Impresso e digital" : formatLabel[item.format]],
  ].filter((row): row is [string, string] => Boolean(row && row[1]));

  const sale = physicalPrice(item);
  const onPromo = promoActive(item) && item.format !== "DIGITAL";
  const printedStock = unitsAvailable(item, "IMPRESSO");
  const formats = formatsOf(item);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": item.kind === "LIVRO" ? "Book" : "Product",
    name: item.name,
    description: item.synopsis || item.description || item.name,
    sku: item.isbn13 || item.slug,
    ...(item.coverUrl ? { image: absoluteUrl(item.coverUrl) } : {}),
    ...(item.isbn13 ? { isbn: item.isbn13 } : {}),
    ...(item.authors ? { author: item.authors } : {}),
    offers: {
      "@type": "Offer",
      priceCurrency: "BRL",
      price: ((item.format === "DIGITAL" ? item.digitalPriceCents || item.priceCents : sale) / 100).toFixed(2),
      availability: item.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: absoluteUrl(`/livraria/p/${item.slug}`),
    },
  };

  return (
    <div className="mx-auto max-w-content px-4 py-10 sm:px-5 md:py-14">
      <JsonLd data={jsonLd} />
      <div className="mb-8 flex items-center justify-between gap-4">
        <Link href="/livraria" className="text-[11px] uppercase tracking-[0.16em] text-mist-dim hover:text-[var(--text)]">
          Livraria
        </Link>
        <SacolaLink />
      </div>
      <article className="grid gap-10 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
        <div className="relative aspect-[2/3] bg-[var(--bg-soft)]">
          {item.coverUrl ? (
            <Image
              src={item.coverUrl}
              alt={item.coverAlt || item.name}
              fill
              priority
              sizes="(min-width: 768px) 256px, 80vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-end p-5">
              <p className="font-display text-3xl text-[var(--text)]">{item.name}</p>
            </div>
          )}
        </div>
        <div>
          {item.category && (
            <Link href={`/livraria/c/${item.category.slug}`} className="kicker hover:text-[var(--text)]">
              {item.category.name}
            </Link>
          )}
          <h1 className="mt-2 font-display text-4xl text-[var(--text)] md:text-5xl">{item.name}</h1>
          <p className="mt-2 text-[11px] uppercase tracking-[0.16em] text-mist-dim">{kindLabel[item.kind]}</p>
          {item.synopsis && <p className="mt-4 max-w-xl text-lg leading-relaxed text-mist-muted">{item.synopsis}</p>}
          <div className="mt-6 space-y-4">
            {item.status !== "PUBLISHED" ? (
              <div>
                <p className="font-display text-3xl text-[var(--text)]">
                  {(item.format === "DIGITAL" ? item.digitalPriceCents || item.priceCents : sale)
                    ? formatCents(item.format === "DIGITAL" ? item.digitalPriceCents || item.priceCents : sale)
                    : "Preço a confirmar"}
                </p>
                <p className="mt-1 text-sm text-mist-muted">Em cadastro · ainda não está à venda</p>
              </div>
            ) : (
              <>
                {formats.includes("IMPRESSO") && (
                  <div>
                    {onPromo && <p className="text-sm text-mist-dim line-through">{formatCents(item.priceCents)}</p>}
                    <p className="font-display text-3xl text-[var(--text)]">{formatCents(sale)}</p>
                    <p className="mt-1 text-sm text-mist-muted">Impresso · {stockLabel(printedStock)}</p>
                    <div className="mt-3">
                      <AddToCartButton slug={item.slug} stock={printedStock} format="IMPRESSO" label="Comprar impresso" />
                    </div>
                  </div>
                )}
                {formats.includes("DIGITAL") && item.digitalPriceCents != null && (
                  <div>
                    <p className="font-display text-3xl text-[var(--text)]">{formatCents(item.digitalPriceCents)}</p>
                    <p className="mt-1 text-sm text-mist-muted">Arquivo digital · liberado depois do pagamento</p>
                    <div className="mt-3">
                      <AddToCartButton slug={item.slug} stock={99} format="DIGITAL" label="Comprar digital" />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          {facts.length > 0 && (
            <dl className="mt-10 grid gap-3 border-t border-[var(--line)] pt-6 sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">{label}</dt>
                  <dd className="mt-1 text-sm text-[var(--text)]">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {item.comboParts.length > 0 && (
            <div className="mt-8">
              <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Neste combo</p>
              <ul className="mt-3 space-y-1 text-sm">
                {item.comboParts.map((part) => (
                  <li key={part.id}>
                    <Link href={`/livraria/p/${part.item.slug}`} className="hover:underline">
                      {part.quantity > 1 ? `${part.quantity}× ` : ""}
                      {part.item.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {item.description && (
            <div className="mt-10 max-w-2xl whitespace-pre-wrap text-base leading-relaxed text-[var(--text)]">
              {item.description}
            </div>
          )}
          {item.backCoverUrl && (
            <figure className="mt-10 max-w-xs">
              <div className="relative aspect-[2/3]">
                <Image src={item.backCoverUrl} alt={item.backCoverAlt || `Contracapa de ${item.name}`} fill sizes="320px" className="object-cover" />
              </div>
              <figcaption className="mt-2 text-[11px] uppercase tracking-[0.16em] text-mist-dim">Contracapa</figcaption>
            </figure>
          )}
        </div>
      </article>
    </div>
  );
}
