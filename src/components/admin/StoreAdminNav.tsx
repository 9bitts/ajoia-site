"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/admin/livraria", label: "Itens", kind: "home" },
  { href: "/admin/livraria/itens/novo", label: "Novo item", kind: "exact" },
  { href: "/admin/livraria/autores", label: "Associados", kind: "prefix" },
  { href: "/admin/livraria/frete", label: "Frete", kind: "prefix" },
  { href: "/admin/livraria/categorias", label: "Categorias", kind: "prefix" },
  { href: "/admin/livraria/pedidos", label: "Pedidos", kind: "prefix" },
] as const;

export function StoreAdminNav() {
  const pathname = usePathname();

  function active(link: (typeof links)[number]) {
    if (link.kind === "exact") return pathname === link.href;
    if (link.kind === "prefix") {
      return pathname === link.href || pathname.startsWith(`${link.href}/`);
    }
    if (pathname === "/admin/livraria") return true;
    return pathname.startsWith("/admin/livraria/itens/") && pathname !== "/admin/livraria/itens/novo";
  }

  return (
    <nav className="desk-subnav" aria-label="Livraria">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={active(link) ? "page" : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
