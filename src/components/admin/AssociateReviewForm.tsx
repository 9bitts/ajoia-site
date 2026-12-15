"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { associateCategories } from "@/lib/associate";

export function AssociateReviewForm({
  id,
  status,
  category,
  registrationNumber,
  refusalNote,
}: {
  id: string;
  status: "PENDING" | "RECEIVED" | "REFUSED";
  category: string;
  registrationNumber: string;
  refusalNote: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState("");

  async function send(action: "save" | "receive" | "refuse" | "reopen", form?: HTMLFormElement) {
    setLoading(action);
    setError("");
    const data = form ? new FormData(form) : new FormData();
    const res = await fetch(`/api/admin/associados/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        category: String(data.get("category") || category || ""),
        registrationNumber: String(data.get("registrationNumber") || registrationNumber || ""),
        refusalNote: String(data.get("refusalNote") || ""),
      }),
    });
    const json = await res.json().catch(() => ({}));
    setLoading("");
    if (!res.ok) {
      setError(json.error || "Não foi possível atualizar a ficha.");
      return;
    }
    router.refresh();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>, action: "save" | "receive" | "refuse") {
    event.preventDefault();
    await send(action, event.currentTarget);
  }

  if (status === "REFUSED") {
    return (
      <div className="border border-white/10 p-6">
        <h2 className="font-display text-2xl text-white">Decisão</h2>
        {refusalNote ? <p className="mt-3 text-sm text-mist-muted">{refusalNote}</p> : null}
        <p className="mt-3 text-sm text-amber-200">Cadastro recusado. O motivo fica só aqui.</p>
        {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}
        <button
          type="button"
          disabled={Boolean(loading)}
          onClick={() => void send("reopen")}
          className="mt-4 border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white disabled:opacity-50"
        >
          {loading === "reopen" ? "Salvando…" : "Devolver para a fila"}
        </button>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      className="space-y-4 border border-white/10 p-6"
      onSubmit={(event) => void onSubmit(event, status === "PENDING" ? "receive" : "save")}
    >
      <h2 className="font-display text-2xl text-white">Registro da associação</h2>
      <p className="text-sm text-mist-muted">
        Categoria e número são preenchidos aqui, depois da conferência.
      </p>
      <label className="block text-sm text-mist-muted">
        Categoria
        <select
          name="category"
          defaultValue={category}
          className="mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50"
        >
          <option value="">Escolher</option>
          {associateCategories.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm text-mist-muted">
        Número do registro
        <input
          name="registrationNumber"
          defaultValue={registrationNumber}
          maxLength={40}
          className="mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50"
        />
      </label>
      {status === "PENDING" ? (
        <label className="block text-sm text-mist-muted">
          Motivo da recusa
          <textarea
            name="refusalNote"
            rows={3}
            maxLength={500}
            placeholder="Fica só no admin. O associado não recebe este texto."
            className="mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50"
          />
        </label>
      ) : null}
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {status === "PENDING" ? (
          <>
            <button
              type="submit"
              disabled={Boolean(loading)}
              className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
            >
              {loading === "receive" ? "Salvando…" : "Receber"}
            </button>
            <button
              type="button"
              disabled={Boolean(loading)}
              onClick={() => void send("refuse", formRef.current || undefined)}
              className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white disabled:opacity-50"
            >
              {loading === "refuse" ? "Salvando…" : "Recusar"}
            </button>
          </>
        ) : (
          <button
            type="submit"
            disabled={Boolean(loading)}
            className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
          >
            {loading === "save" ? "Salvando…" : "Salvar registro"}
          </button>
        )}
      </div>
    </form>
  );
}
