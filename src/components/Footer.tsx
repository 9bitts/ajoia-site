import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { NewsletterLine } from "@/components/Newsletter";
import {
  footerAjoia,
  footerInstitucional,
  footerLivraria,
  footerSupport,
  livrariaPublic,
  navSections,
  sectionHref,
  siteConfig,
} from "@/data/site";

const columnTitle =
  "text-[11px] font-bold uppercase leading-relaxed tracking-[0.14em] text-white/45";

const itemClass =
  "flex min-h-11 items-center text-sm text-white/75 transition-colors hover:text-[#e8c56b]";

function Column({
  title,
  titleHref,
  links,
}: {
  title: string;
  titleHref?: string;
  links: readonly { href: string; label: string }[];
}) {
  const titleClass = titleHref
    ? `${columnTitle} transition-colors hover:text-[#e8c56b]`
    : columnTitle;

  return (
    <div>
      {titleHref ? (
        <Link href={titleHref} className={`inline-block max-w-[12rem] ${titleClass}`}>
          {title}
        </Link>
      ) : (
        <p className={`max-w-[12rem] ${columnTitle}`}>{title}</p>
      )}
      <ul className="mt-3">
        {links.map((link) => (
          <li key={`${title}-${link.href}-${link.label}`}>
            <Link href={link.href} className={itemClass}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  const sections = navSections
    .filter((section) => section.slug !== "colunistas")
    .map((section) => ({
      href: sectionHref(section.slug),
      label: section.label,
    }));

  return (
    <footer className="on-dark border-t border-[#e8c56b]/30 bg-[#111113] text-white">
      <div className="mx-auto grid max-w-content gap-x-8 gap-y-12 px-5 py-16 md:grid-cols-2 lg:grid-cols-12">
        <div className="md:col-span-2 lg:col-span-3">
          <BrandLogo href="/" size="lg" />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/70">
            Compromisso com os fatos, ética profissional e liberdade de
            expressão.
          </p>
          <p className="mt-6 text-xs uppercase tracking-[0.18em] text-[#e8c56b]">
            Sede · {siteConfig.city}
          </p>
        </div>

        <div className="lg:col-span-2">
          <Column title="Institucional" links={footerInstitucional} />
        </div>

        <div className="lg:col-span-2">
          <Column title="A AJOIA Brasil" links={footerAjoia} />
        </div>

        <div className="lg:col-span-2">
          <Column title="Seções" links={sections} />
        </div>

        {livrariaPublic && (
          <div className="lg:col-span-1">
            <Column title="Livraria, AJOIA Brasil" titleHref="/livraria" links={footerLivraria} />
          </div>
        )}

        {footerSupport.length > 0 && (
          <div className="lg:col-span-2">
            <Column title="Apoie o jornalismo independente" links={footerSupport} />
          </div>
        )}
      </div>

      <NewsletterLine />

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-content flex-col gap-3 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 text-xs text-white/45 md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} {siteConfig.name}. Todos os direitos
            reservados.
          </p>
          <p className="max-w-xl leading-relaxed">
            Artigos e opiniões são de inteira responsabilidade dos colunistas. O
            portal não se responsabiliza por ideias ou posicionamentos expressos
            nos textos.
          </p>
        </div>
      </div>
    </footer>
  );
}
