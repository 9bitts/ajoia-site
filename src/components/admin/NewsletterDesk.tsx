"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type SubscriberRow = {
  id: string;
  email: string;
  confirmed: boolean;
  createdLabel: string;
  confirmedLabel: string | null;
};

export function NewsletterDesk({
  rows,
  resendOn,
}: {
  rows: SubscriberRow[];
  resendOn: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState("");
  const [busyAction, setBusyAction] = useState<"mail" | "remove" | "">("");
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const confirmedIds = rows.filter((row) => row.confirmed).map((row) => row.id);

  async function run(id: string, path: string, method: "POST" | "DELETE", action: "mail" | "remove") {
    setBusyId(id);
    setBusyAction(action);
    setError("");
    setNotice("");
    const res = await fetch(path, { method });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusyId("");
    setBusyAction("");
    if (!res.ok) {
      setError(json?.error || "Não foi possível concluir.");
      return;
    }
    router.refresh();
  }

  async function syncPage() {
    if (confirmedIds.length === 0) return;
    setSyncing(true);
    setError("");
    setNotice("");
    const res = await fetch("/api/newsletter/subscribers/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: confirmedIds }),
    });
    const json = (await res.json().catch(() => null)) as { error?: string; copied?: number } | null;
    setSyncing(false);
    if (!res.ok) {
      setError(json?.error || "Não foi possível copiar para o Resend.");
      return;
    }
    setNotice(
      json?.copied === 1
        ? "1 confirmado copiado para o Resend."
        : `${json?.copied ?? 0} confirmados copiados para o Resend.`
    );
  }

  return (
    <div>
      {resendOn && confirmedIds.length > 0 && (
        <div className="mb-4">
          <button
            type="button"
            disabled={syncing || Boolean(busyId)}
            onClick={() => void syncPage()}
            className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white hover:border-gold/60 disabled:opacity-50"
          >
            {syncing ? "Copiando…" : "Copiar confirmados desta página para o Resend"}
          </button>
        </div>
      )}
      {notice && <p className="mb-4 text-sm text-emerald-300">{notice}</p>}
      {error && <p className="mb-4 text-sm text-red-300">{error}</p>}
      <ul className="space-y-3">
        {rows.map((row) => {
          const loading = busyId === row.id;
          return (
            <li key={row.id} className="border border-white/10 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-white">{row.email}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                    Pedido em {row.createdLabel}
                    {row.confirmedLabel ? ` · confirmado em ${row.confirmedLabel}` : ""}
                  </p>
                  <p className={row.confirmed ? "mt-2 text-xs text-emerald-300" : "mt-2 text-xs text-amber-200"}>
                    {row.confirmed ? "Na lista" : "Aguardando o clique no e-mail"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!row.confirmed && (
                    <button
                      type="button"
                      disabled={loading || syncing}
                      onClick={() =>
                        void run(row.id, `/api/newsletter/subscribers/${row.id}/confirm`, "POST", "mail")
                      }
                      className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist hover:border-mist/50 hover:text-white disabled:opacity-50"
                    >
                      {loading && busyAction === "mail" ? "Enviando…" : "Reenviar confirmação"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={loading || syncing}
                    onClick={() => {
                      if (!confirm(`Tirar ${row.email} da lista?`)) return;
                      void run(row.id, `/api/newsletter/subscribers/${row.id}`, "DELETE", "remove");
                    }}
                    className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist hover:border-red-300/60 hover:text-white disabled:opacity-50"
                  >
                    {loading && busyAction === "remove" ? "Removendo…" : "Remover"}
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
