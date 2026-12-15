"use client";

import { FormEvent, useState } from "react";

export function AssociateGateForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/admin/associados/acesso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setLoading(false);
      setError(data?.error || "Não foi possível abrir as fichas.");
      return;
    }
    window.location.reload();
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 max-w-md space-y-5">
      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
          Senha das fichas
        </span>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-base text-white outline-none focus:border-gold/60"
        />
      </label>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      <button
        type="submit"
        disabled={loading}
        className="btn-primary min-h-11 px-5 text-xs uppercase tracking-[0.14em] disabled:opacity-50"
      >
        {loading ? "Abrindo…" : "Abrir fichas"}
      </button>
    </form>
  );
}

export function AssociateDeskLock() {
  const [loading, setLoading] = useState(false);

  async function lock() {
    setLoading(true);
    await fetch("/api/admin/associados/acesso", { method: "DELETE" });
    window.location.reload();
  }

  return (
    <button
      type="button"
      onClick={lock}
      disabled={loading}
      className="border border-white/15 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist-muted hover:text-white disabled:opacity-50"
    >
      {loading ? "Trancando…" : "Trancar fichas"}
    </button>
  );
}
