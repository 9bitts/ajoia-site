"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function SearchSyncButton({ first }: { first: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/admin/search-console", { method: "POST" });
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; articles?: number; error?: string }
        | null;
      if (res.ok && json?.ok) {
        const count = json.articles ?? 0;
        setResult({
          ok: true,
          text: count === 1 ? "1 matéria atualizada." : `${count} matérias atualizadas.`,
        });
      } else {
        setResult({ ok: false, text: json?.error || "Não foi possível atualizar." });
      }
      router.refresh();
    } catch {
      setResult({ ok: false, text: "Sem conexão. Tente de novo." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void run()}
        className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
      >
        {busy ? "Buscando no Google…" : first ? "Testar e buscar números" : "Atualizar agora"}
      </button>
      {result && (
        <p role="status" className={`desk-note ${result.ok ? "is-ok" : "is-bad"}`}>
          {result.text}
        </p>
      )}
    </div>
  );
}
