"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";

type Props = {
  pages: number;
};

function pageSrc(page: number) {
  return `/api/midiakit/pagina/${page}`;
}

export function MidiakitBook({ pages }: Props) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [dragStart, setDragStart] = useState<number | null>(null);

  const go = useCallback(
    (next: number) => {
      if (next < 1 || next > pages || next === page) return;
      setDirection(next > page ? 1 : -1);
      setPage(next);
    },
    [page, pages]
  );

  useEffect(() => {
    for (let index = 1; index <= pages; index += 1) {
      const image = new Image();
      image.src = pageSrc(index);
    }
  }, [pages]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(page + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(page - 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, page]);

  async function logout() {
    await fetch("/api/midiakit/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <BrandLogo size="sm" />
        <p className="hidden text-[11px] uppercase tracking-[0.22em] text-[#c6a35a] sm:block">
          Mídia Kit
        </p>
        <button
          type="button"
          onClick={logout}
          className="touch-manipulation text-[11px] uppercase tracking-[0.16em] text-white/70 hover:text-white"
        >
          Sair
        </button>
      </header>

      <div className="relative flex flex-1 items-center justify-center px-2 pb-2 sm:px-20">
        <TurnButton
          direction="left"
          label="Página anterior"
          disabled={page === 1}
          onClick={() => go(page - 1)}
          className="absolute left-4 top-1/2 hidden -translate-y-1/2 sm:grid"
        />

        <div
          className="flex w-full max-w-6xl touch-pan-y items-stretch justify-center select-none"
          onPointerDown={(event) => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            setDragStart(event.clientX);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={(event) => {
            if (dragStart == null) return;
            const delta = event.clientX - dragStart;
            setDragStart(null);
            if (delta > 48) go(page - 1);
            else if (delta < -48) go(page + 1);
          }}
          onPointerCancel={() => setDragStart(null)}
        >
          <div
            aria-hidden
            className="w-5 shrink-0 rounded-l-md sm:w-8"
            style={{
              backgroundColor: "#2c261e",
              backgroundImage:
                "radial-gradient(circle at 28% 14px, #efe8dc 0 4px, #8d8374 5px, transparent 6px)",
              backgroundSize: "100% 28px",
              boxShadow: "inset -8px 0 12px rgba(0,0,0,0.35)",
            }}
          />
          <div className="relative min-w-0 flex-1 bg-white shadow-[0_16px_36px_rgba(0,0,0,0.45)] sm:flex-none sm:shadow-[10px_12px_0_#d9d3c7,18px_20px_0_#c2baad,0_28px_50px_rgba(0,0,0,0.45)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={page}
              src={pageSrc(page)}
              alt={`Página ${page} do mídia kit`}
              draggable={false}
              className={`block h-auto max-h-[calc(100dvh-13rem)] w-full bg-white [-webkit-touch-callout:none] sm:max-h-[calc(100dvh-8.5rem)] sm:w-auto sm:max-w-[min(100%,calc(100vw-11rem))] ${
                direction > 0 ? "midiakit-turn-next" : "midiakit-turn-prev"
              }`}
            />
          </div>
        </div>

        <TurnButton
          direction="right"
          label="Próxima página"
          disabled={page === pages}
          onClick={() => go(page + 1)}
          className="absolute right-4 top-1/2 hidden -translate-y-1/2 sm:grid"
        />
      </div>

      <footer className="flex flex-col items-center gap-1 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1">
        <div className="flex items-center justify-center gap-5 sm:hidden">
          <TurnButton
            direction="left"
            label="Página anterior"
            disabled={page === 1}
            onClick={() => go(page - 1)}
          />
          <p className="min-w-14 text-center text-sm tabular-nums tracking-[0.14em] text-white/80" aria-live="polite">
            {page} / {pages}
          </p>
          <TurnButton
            direction="right"
            label="Próxima página"
            disabled={page === pages}
            onClick={() => go(page + 1)}
          />
        </div>
        <p className="hidden text-sm tabular-nums tracking-[0.14em] text-white/80 sm:block" aria-live="polite">
          {page} / {pages}
        </p>
        <div className="flex items-center">
          {Array.from({ length: pages }, (_, index) => {
            const number = index + 1;
            const current = number === page;
            return (
              <button
                key={number}
                type="button"
                aria-label={`Ir para a página ${number}`}
                aria-current={current ? "page" : undefined}
                onClick={() => go(number)}
                className="touch-manipulation grid h-11 w-8 place-items-center"
              >
                <span
                  className={`h-1.5 rounded-full transition ${
                    current ? "w-6 bg-[#c6a35a]" : "w-1.5 bg-white/35"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
}

function TurnButton({
  direction,
  label,
  disabled,
  onClick,
  className = "",
}: {
  direction: "left" | "right";
  label: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`touch-manipulation grid h-12 w-12 place-items-center rounded-full border border-[#c6a35a]/80 bg-[#1b1814]/95 text-[#e8c56b] shadow-lg transition hover:bg-[#c6a35a] hover:text-[#1b1814] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-[#1b1814]/95 disabled:hover:text-[#e8c56b] sm:h-14 sm:w-14 ${className}`}
    >
      <Arrow direction={direction} />
    </button>
  );
}

function Arrow({ direction }: { direction: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden fill="none">
      <path
        d={direction === "left" ? "M14.5 5.5 8 12l6.5 6.5" : "M9.5 5.5 16 12l-6.5 6.5"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
