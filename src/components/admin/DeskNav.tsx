"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";

export type DeskLink = {
  href: string;
  label: string;
  match: "exact" | "prefix";
};

export type DeskGroup = {
  label: string;
  links: DeskLink[];
};

export function DeskNav({
  groups,
  userName,
  footer,
}: {
  groups: DeskGroup[];
  userName: string;
  footer: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia("(min-width: 1024px)");
    if (wide.matches) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const unlock = () => {
      if (wide.matches) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", unlock);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", unlock);
      document.body.style.overflow = previous;
    };
  }, [open]);

  function current(link: DeskLink) {
    if (link.match === "exact") return pathname === link.href;
    return pathname === link.href || pathname.startsWith(`${link.href}/`);
  }

  return (
    <>
      <header className="desk-bar">
        <BrandLogo href="/" size="sm" native />
        <button
          type="button"
          className="desk-menu-btn"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Fechar" : "Menu"}
        </button>
      </header>
      {open ? (
        <button
          type="button"
          className="desk-backdrop"
          aria-label="Fechar menu"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <aside id={panelId} className={open ? "desk-nav is-open" : "desk-nav"}>
        <div className="desk-nav-brand">
          <BrandLogo href="/" size="sm" native />
          <p className="kicker">Redação</p>
        </div>
        <nav className="desk-nav-groups" aria-label="Redação">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="desk-nav-label">{group.label}</p>
              {group.links.map((link) => (
                <Link
                  key={`${group.label}-${link.href}-${link.label}`}
                  href={link.href}
                  aria-current={current(link) ? "page" : undefined}
                  className="desk-nav-link"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="desk-nav-foot">
          <p className="desk-nav-user">{userName}</p>
          {footer}
        </div>
      </aside>
    </>
  );
}
