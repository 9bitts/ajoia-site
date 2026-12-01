"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function NewsletterRoster({
  confirmedCount,
  onResend,
  departed,
  resendOn,
}: {
  confirmedCount: number;
  onResend: number | null;
  departed: number;
  resendOn: boolean;
}) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!resendOn || confirmedCount === 0) return null;

  const missing = onResend === null ? null : Math.max(0, confirmedCount - onResend - departed);

  async function copyAll() {
    setSyncing(true);
    setError("");
    setNotice("");
    const res = await fetch("/api/newsletter/subscribers/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    const json = (await res.json().catch(() => null)) as
      | { error?: string; copied?: number; skipped?: number; remaining?: number }
      | null;
    setSyncing(false);
    if (!res.ok) {
      setError(json?.error || "Não foi possível copiar para o Resend.");
      return;
    }
    const copied = json?.copied ?? 0;
    const remaining = json?.remaining ?? 0;
    const skipped = json?.skipped ?? 0;
    const parts = [
      copied === 1 ? "1 confirmado copiado." : `${copied} confirmados copiados.`,
      skipped ? `${skipped} já tinham saído no Resend.` : "",
      remaining ? `Ainda faltam ${remaining}. Clique de novo.` : "A lista do Resend foi conferida.",
    ].filter(Boolean);
    setNotice(parts.join(" "));
    router.refresh();
  }

  return (
    <div className="mt-6 max-w-2xl border border-white/10 px-4 py-4">
      <p className="text-sm leading-relaxed text-mist-muted">
        {onResend === null
          ? "Não deu para consultar a lista no Resend agora."
          : missing === 0
            ? departed
              ? `Quem ainda pode receber está na lista do Resend. ${departed === 1 ? "1 já saiu por lá e não volta nesta cópia." : `${departed} já saíram por lá e não voltam nesta cópia.`}`
              : "Todos os confirmados estão na lista do Resend."
            : `${onResend} de ${confirmedCount} confirmados estão na lista do Resend. ${missing === 1 ? "Falta 1." : `Faltam ${missing}.`}${departed ? ` ${departed === 1 ? "1 já saiu por lá." : `${departed} já saíram por lá.`}` : ""}`}
      </p>
      {missing !== 0 && (
        <button
          type="button"
          disabled={syncing}
          onClick={() => void copyAll()}
          className="mt-3 border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white hover:border-gold/60 disabled:opacity-50"
        >
          {syncing ? "Copiando…" : "Copiar confirmados que ainda não estão no Resend"}
        </button>
      )}
      {notice && <p className="mt-3 text-sm text-emerald-300">{notice}</p>}
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
    </div>
  );
}
