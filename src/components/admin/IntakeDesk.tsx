"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type Columnist = { id: string; name: string };
type Intake = {
  id: string;
  name: string;
  siteUrl: string;
  authorId: string;
  authorName: string;
  enabled: boolean;
  lastRunLabel: string;
  lastImported: number;
  lastError: string;
};

const field =
  "w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50";

export function IntakeDesk({
  intakes,
  columnists,
}: {
  intakes: Intake[];
  columnists: Columnist[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  async function send(url: string, method: string, body?: unknown) {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(json.error || "Não foi possível concluir.");
    }
    return json;
  }

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("nova");
    setError("");
    setNotice("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await send("/api/admin/coletas", "POST", {
        name: String(form.get("name") || ""),
        siteUrl: String(form.get("siteUrl") || ""),
        authorId: String(form.get("authorId") || ""),
        enabled: form.get("enabled") === "on",
      });
      formElement.reset();
      setNotice("Coleta adicionada.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível adicionar.");
    } finally {
      setBusy("");
    }
  }

  async function toggle(intake: Intake) {
    setBusy(intake.id);
    setError("");
    try {
      await send(`/api/admin/coletas/${intake.id}`, "PATCH", { enabled: !intake.enabled });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível atualizar.");
    } finally {
      setBusy("");
    }
  }

  async function pull(intake: Intake) {
    setBusy(intake.id);
    setError("");
    setNotice("");
    try {
      const result = await send(`/api/admin/coletas/${intake.id}/buscar`, "POST");
      if (result.error) {
        setError(result.error);
      } else if (result.imported > 0) {
        setNotice(
          result.imported === 1
            ? "1 matéria entrou em Pendências."
            : `${result.imported} matérias entraram em Pendências.`
        );
      } else {
        setNotice("Nenhuma matéria nova desde a última coleta.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "A coleta falhou.");
    } finally {
      setBusy("");
    }
  }

  async function remove(intake: Intake) {
    if (!window.confirm(`Remover a coleta ${intake.name}? As matérias já criadas continuam em Pendências.`)) {
      return;
    }
    setBusy(intake.id);
    setError("");
    try {
      await send(`/api/admin/coletas/${intake.id}`, "DELETE");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível remover.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div>
        {intakes.length === 0 ? (
          <p className="border border-white/10 px-4 py-6 text-sm text-mist-muted">
            Nenhuma coleta ainda. Adicione o link de um colunista ao lado.
          </p>
        ) : (
          <ul className="space-y-3">
            {intakes.map((intake) => (
              <li key={intake.id} className="border border-white/10 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-2xl text-white">{intake.name}</p>
                    <p className="mt-1 truncate text-sm text-mist-muted">{intake.siteUrl}</p>
                    <p className="mt-1 text-sm text-white">{intake.authorName}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy === intake.id}
                    onClick={() => void toggle(intake)}
                    className={
                      intake.enabled
                        ? "min-h-11 border border-gold px-3 text-[11px] uppercase tracking-[0.14em] text-gold"
                        : "min-h-11 border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist"
                    }
                  >
                    {intake.enabled ? "Ligada" : "Desligada"}
                  </button>
                </div>
                <p className="mt-3 text-xs text-mist-dim">
                  {intake.lastRunLabel
                    ? `Última coleta: ${intake.lastRunLabel}. ${intake.lastImported} ${intake.lastImported === 1 ? "matéria nova" : "matérias novas"}.`
                    : "Ainda não rodou."}
                </p>
                {intake.lastError && (
                  <p className="mt-2 text-sm text-red-300" role="alert">
                    {intake.lastError}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busy === intake.id}
                    onClick={() => void pull(intake)}
                    className="min-h-11 border border-white/20 px-3 text-[11px] uppercase tracking-[0.14em] text-mist hover:text-white"
                  >
                    Buscar agora
                  </button>
                  <button
                    type="button"
                    disabled={busy === intake.id}
                    onClick={() => void remove(intake)}
                    className="min-h-11 px-3 text-[11px] uppercase tracking-[0.14em] text-mist-dim hover:text-white"
                  >
                    Remover
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className="mt-4 text-sm text-red-300" role="alert">
            {error}
          </p>
        )}
        {notice && <p className="mt-4 text-sm text-mist-muted">{notice}</p>}
      </div>

      <form onSubmit={onCreate} className="space-y-4 border border-white/10 p-6">
        <h2 className="font-display text-2xl text-white">Nova coleta</h2>
        <p className="text-sm leading-relaxed text-mist-muted">
          O link é o site do colunista. Ligada, a Ajoia busca as matérias novas
          todo dia de manhã e deixa em Pendências. Desligada, a rotina pula esse site.
        </p>
        <input name="name" required placeholder="Nome (ex.: Minas Conexão)" className={field} />
        <input
          name="siteUrl"
          required
          type="url"
          placeholder="https://minasconexao.com.br/"
          className={field}
        />
        <select name="authorId" required defaultValue="" className={field}>
          <option value="" disabled>
            Colunista
          </option>
          {columnists.map((columnist) => (
            <option key={columnist.id} value={columnist.id}>
              {columnist.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-mist-muted">
          <input name="enabled" type="checkbox" className="size-4" />
          Já começar ligada
        </label>
        <button
          type="submit"
          disabled={busy === "nova" || columnists.length === 0}
          className="min-h-11 border border-gold px-4 text-[11px] uppercase tracking-[0.14em] text-gold disabled:opacity-50"
        >
          Adicionar
        </button>
      </form>
    </div>
  );
}
