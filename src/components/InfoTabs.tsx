"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

export type InfoTab = {
  id: string;
  label: string;
  href?: string;
  panel?: ReactNode;
};

export function InfoTabs({ tabs, label }: { tabs: InfoTab[]; label: string }) {
  const panels = tabs.filter((tab) => !tab.href);
  const [active, setActive] = useState(panels[0]?.id ?? "");

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (panels.some((tab) => tab.id === hash)) setActive(hash);
    // The hash is only available in the browser, after the first paint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function open(id: string) {
    setActive(id);
    const url = `${window.location.pathname}${window.location.search}#${id}`;
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="mt-10">
      <div
        role="tablist"
        aria-label={label}
        className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-px sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {tabs.map((tab) => {
          const selected = !tab.href && tab.id === active;
          const className = `inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-[11px] font-bold uppercase tracking-[0.14em] transition-colors ${
            selected
              ? "border-[var(--gold)] text-[var(--text)]"
              : "border-transparent text-mist-dim hover:text-[var(--text)]"
          }`;

          if (tab.href) {
            return (
              <Link key={tab.id} href={tab.href} className={className}>
                {tab.label}
              </Link>
            );
          }

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${tab.id}-tab`}
              aria-selected={selected}
              aria-controls={`${tab.id}-panel`}
              className={className}
              onClick={() => open(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {panels.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${tab.id}-panel`}
          aria-labelledby={`${tab.id}-tab`}
          hidden={tab.id !== active}
          className="border-t border-[var(--line)] pt-8"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
