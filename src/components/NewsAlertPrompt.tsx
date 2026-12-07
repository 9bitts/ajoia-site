"use client";

import { useEffect, useState } from "react";
import { enableNewsAlert, syncGrantedNewsAlert } from "@/lib/news-alert-client";

const SNOOZE_KEY = "ajoia-aviso";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

function analyticsWaiting() {
  const gtm = process.env.NEXT_PUBLIC_GTM_ID || "";
  const ga = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "";
  const on = /^GTM-[A-Z0-9]+$/.test(gtm) || /^G-[A-Z0-9]+$/.test(ga);
  if (!on) return false;
  try {
    return !localStorage.getItem("ajoia-consent");
  } catch {
    return false;
  }
}

function snoozed() {
  try {
    const until = Number(localStorage.getItem(SNOOZE_KEY));
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

function snooze() {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
  } catch {
    // Sem armazenamento, o cartão só some nesta visita.
  }
}

function supportsAlert() {
  return "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
}

export function NewsAlertPrompt() {
  const [open, setOpen] = useState(false);
  const [publicKey, setPublicKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supportsAlert()) return;
    const signal = { cancelled: false };

    async function waitFor(done: () => boolean) {
      if (done() || signal.cancelled) return;
      await new Promise<void>((resolve) => {
        const finish = () => {
          observer.disconnect();
          window.clearTimeout(timer);
          resolve();
        };
        const observer = new MutationObserver(() => {
          if (signal.cancelled || done()) finish();
        });
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["class"],
        });
        const timer = window.setTimeout(finish, 8000);
        if (done()) finish();
      });
    }

    async function waitForConsent() {
      while (!signal.cancelled && analyticsWaiting()) {
        await new Promise((resolve) => window.setTimeout(resolve, 250));
      }
    }

    void (async () => {
      const response = await fetch("/api/avisos");
      if (!response.ok || signal.cancelled) return;
      const json = (await response.json()) as { enabled?: boolean; publicKey?: string };
      if (!json.enabled || !json.publicKey || signal.cancelled) return;

      if (Notification.permission === "granted") {
        void syncGrantedNewsAlert(json.publicKey);
        return;
      }
      if (Notification.permission !== "default" || snoozed()) return;

      await waitFor(() => !document.documentElement.classList.contains("intro-lock"));
      await waitForConsent();
      await new Promise((resolve) => window.setTimeout(resolve, 700));
      if (
        signal.cancelled ||
        snoozed() ||
        analyticsWaiting() ||
        Notification.permission !== "default"
      ) {
        return;
      }
      setPublicKey(json.publicKey);
      setOpen(true);
    })();

    return () => {
      signal.cancelled = true;
    };
  }, []);

  if (!open) return null;

  async function activate() {
    if (busy || !publicKey) return;
    setBusy(true);
    setError("");
    const result = await enableNewsAlert(publicKey);
    setBusy(false);
    if (result === "granted") {
      try {
        localStorage.removeItem(SNOOZE_KEY);
      } catch {
        // A permissão já vale no navegador.
      }
      setOpen(false);
      return;
    }
    if (result === "error") {
      setError("Não foi possível ativar o aviso agora.");
      return;
    }
    snooze();
    setOpen(false);
  }

  return (
    <section
      className="news-alert fixed z-50 w-[min(22.5rem,calc(100vw-1.5rem))] rounded-2xl border border-black/5 bg-white p-4 text-[#141416] shadow-[0_16px_40px_rgba(0,0,0,0.16)] bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))]"
      aria-labelledby="news-alert-title"
    >
      <div className="flex items-start gap-3">
        <img
          src="/aviso.png"
          alt=""
          width={48}
          height={48}
          className="h-12 w-12 shrink-0 rounded-xl object-cover"
        />
        <p id="news-alert-title" className="pt-0.5 text-[15px] font-semibold leading-snug">
          Receba as notícias novas da Ajoia
        </p>
      </div>
      <p className="mt-3 text-center text-[13px] leading-relaxed text-[#5c6370]">
        Um aviso discreto quando sair matéria nova.
        <br />
        Você pode desativar quando quiser.
      </p>
      {error ? <p className="mt-2 text-center text-xs text-[#9f1d1d]">{error}</p> : null}
      <div className="mt-4 flex items-center justify-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void activate()}
          className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#111113] px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Ativando…" : "Ativar"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            snooze();
            setOpen(false);
          }}
          className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#e4e4e7] bg-white px-4 text-sm font-medium text-[#141416] disabled:opacity-60"
        >
          Agora não
        </button>
      </div>
    </section>
  );
}
