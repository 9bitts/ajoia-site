"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type InviteRow = {
  id: string;
  label: string;
  url: string;
  enabled: boolean;
  open: boolean;
  expiresLabel: string;
  count: number;
};

export function AssociateInviteDesk({ invites }: { invites: InviteRow[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState("");

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = event.currentTarget;
    const payload = {
      label: String(new FormData(form).get("label") || ""),
      days: Number(new FormData(form).get("days") || 90),
    };
    const res = await fetch("/api/admin/associados/convites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(json.error || "Não foi possível criar o convite.");
      return;
    }
    form.reset();
    router.refresh();
  }

  async function toggle(id: string, enabled: boolean) {
    setError("");
    const res = await fetch(`/api/admin/associados/convites/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Não foi possível atualizar o convite.");
      return;
    }
    router.refresh();
  }

  async function copy(url: string, id: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(id);
    } catch {
      setCopied("");
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        {invites.length === 0 ? (
          <p className="text-sm text-mist-muted">Nenhum convite ainda.</p>
        ) : (
          <ul className="space-y-3">
            {invites.map((invite) => (
              <li key={invite.id} className="border border-white/10 px-4 py-4 text-sm">
                <p className="font-display text-xl text-white">{invite.label || "Convite"}</p>
                <p className="mt-2 break-all text-mist-muted">{invite.url}</p>
                <p className="mt-2 text-xs uppercase tracking-[0.14em] text-mist-dim">
                  {invite.open ? "Aberto" : invite.enabled ? "Vencido" : "Desligado"} ·{" "}
                  {invite.expiresLabel} · {invite.count}{" "}
                  {invite.count === 1 ? "cadastro" : "cadastros"}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copy(invite.url, invite.id)}
                    className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white hover:border-gold/60"
                  >
                    {copied === invite.id ? "Copiado" : "Copiar link"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggle(invite.id, !invite.enabled)}
                    className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist hover:border-mist/50 hover:text-white"
                  >
                    {invite.enabled ? "Desligar" : "Ligar"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <form onSubmit={onCreate} className="space-y-4 border border-white/10 p-6">
        <h2 className="font-display text-2xl text-white">Novo convite</h2>
        <p className="text-sm text-mist-muted">
          O mesmo link pode ser enviado a vários associados até ser desligado ou vencer.
        </p>
        <input
          name="label"
          placeholder="Nome interno do convite"
          className="w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50"
        />
        <select
          name="days"
          defaultValue="90"
          className="w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50"
        >
          <option value="30">30 dias</option>
          <option value="90">90 dias</option>
          <option value="180">180 dias</option>
          <option value="0">Sem prazo</option>
        </select>
        {error ? <p className="text-sm text-red-300">{error}</p> : null}
        <button
          type="submit"
          disabled={loading}
          className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
        >
          {loading ? "Criando…" : "Criar link"}
        </button>
      </form>
    </div>
  );
}
