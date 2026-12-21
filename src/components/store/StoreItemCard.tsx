import Image from "next/image";
import Link from "next/link";
import type { StoreCategory, StoreItem } from "@prisma/client";
import { formatCents, kindLabel, stockLabel } from "@/lib/store-format";
import { physicalPrice, promoActive } from "@/lib/store-price";

export type CardItem = StoreItem & {
  category: Pick<StoreCategory, "slug" | "name"> | null;
};

export function StoreItemCard({ item }: { item: CardItem }) {
  return (
    <Link href={`/livraria/p/${item.slug}`} className="group block">
      <div className="relative aspect-[2/3] overflow-hidden bg-[var(--bg-soft)]">
        {item.coverUrl ? (
          <Image
            src={item.coverUrl}
            alt={item.coverAlt || item.name}
            fill
            sizes="(min-width: 1024px) 240px, 45vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-end p-4">
            <p className="font-display text-2xl leading-tight text-[var(--text)]">{item.name}</p>
          </div>
        )}
      </div>
      <p className="mt-3 text-[11px] uppercase tracking-[0.16em] text-mist-dim">
        {item.authors || kindLabel[item.kind]}
        {item.format === "DIGITAL" ? " · Digital" : ""}
        {item.isCombo ? " · Combo" : ""}
      </p>
      <h2 className="mt-1 font-display text-2xl leading-tight text-[var(--text)] transition-colors group-hover:text-gold">
        {item.name}
      </h2>
      <p className="mt-2 text-sm text-[var(--text)]">
        {item.status === "DRAFT" && !(item.format === "DIGITAL" ? item.digitalPriceCents || item.priceCents : item.priceCents) ? (
          "Preço a confirmar"
        ) : (
          <>
            {promoActive(item) && item.format !== "DIGITAL" && (
              <span className="mr-2 text-mist-dim line-through">{formatCents(item.priceCents)}</span>
            )}
            {formatCents(item.format === "DIGITAL" ? item.digitalPriceCents || item.priceCents : physicalPrice(item))}
          </>
        )}
      </p>
      <p className="mt-1 text-xs text-mist-muted">
        {item.status === "DRAFT"
          ? "Em cadastro"
          : item.format === "DIGITAL"
            ? "Arquivo digital"
            : item.isCombo
              ? "Combo"
              : stockLabel(item.stock)}
      </p>
    </Link>
  );
}
