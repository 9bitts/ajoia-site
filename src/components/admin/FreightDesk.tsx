"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { centsToInput } from "@/lib/store-format";

const field = "mt-2 w-full border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none";

type Band = {
  service: "PAC" | "SEDEX";
  maxGrams: number;
  sameStateCents: number;
  otherStateCents: number;
};

function toCents(value: string) {
  const raw = value.trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (!raw) return 0;
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  return Math.round(Number(normalized) * 100);
}

export function FreightDesk({
  originZip,
  originState,
  discount,
  bands,
}: {
  originZip: string;
  originState: string;
  discount: number;
  bands: Band[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(bands);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const res = await fetch("/api/livraria/frete", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        originZip: String(data.get("originZip") || ""),
        originState: String(data.get("originState") || ""),
        freightDiscountPercent: Number(data.get("discount") || 0),
        bands: rows.map((row, index) => ({
          service: row.service,
          maxGrams: Number(data.get(`grams-${index}`) || row.maxGrams),
          sameStateCents: toCents(String(data.get(`same-${index}`) || "")),
          otherStateCents: toCents(String(data.get(`other-${index}`) || "")),
        })),
      }),
    });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    setLoading(false);
    if (!res.ok) {
      setError(json?.error || "Não foi possível salvar a tabela.");
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <label className="text-sm text-mist-muted">
          CEP de origem da Ajoia
          <input name="originZip" defaultValue={originZip} className={field} />
        </label>
        <label className="text-sm text-mist-muted">
          UF de origem
          <input name="originState" maxLength={2} defaultValue={originState} className={field} />
        </label>
        <label className="text-sm text-mist-muted">
          Desconto do contrato (%)
          <input name="discount" type="number" min={0} max={40} defaultValue={discount} className={field} />
        </label>
      </div>
      <p className="text-sm text-mist-muted">
        Enquanto os Correios não devolverem o preço pelo contrato, a livraria usa esta tabela. O desconto da minuta fica entre 0% e 40%. Cada associado pode ter o próprio CEP; se não tiver, vale o da Ajoia.
      </p>
      <div className="desk-table overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-[11px] uppercase tracking-[0.14em] text-mist-dim">
            <tr>
              <th className="px-3 py-2 font-medium">Serviço</th>
              <th className="px-3 py-2 font-medium">Até (g)</th>
              <th className="px-3 py-2 font-medium">Mesma UF (R$)</th>
              <th className="px-3 py-2 font-medium">Outra UF (R$)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.service}-${row.maxGrams}-${index}`} className="border-t border-white/10">
                <td className="px-3 py-2">
                  <select
                    value={row.service}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, service: event.target.value === "SEDEX" ? "SEDEX" : "PAC" } : item,
                        ),
                      )
                    }
                    className="border border-white/15 bg-black/40 px-2 py-2 text-white"
                  >
                    <option value="PAC">PAC</option>
                    <option value="SEDEX">SEDEX</option>
                  </select>
                </td>
                <td className="px-3 py-2">
                  <input name={`grams-${index}`} type="number" min={1} defaultValue={row.maxGrams} className="w-28 border border-white/15 bg-black/40 px-2 py-2 text-white" />
                </td>
                <td className="px-3 py-2">
                  <input name={`same-${index}`} defaultValue={centsToInput(row.sameStateCents)} className="w-28 border border-white/15 bg-black/40 px-2 py-2 text-white" />
                </td>
                <td className="px-3 py-2">
                  <input name={`other-${index}`} defaultValue={centsToInput(row.otherStateCents)} className="w-28 border border-white/15 bg-black/40 px-2 py-2 text-white" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        className="text-xs uppercase tracking-[0.14em] text-mist-dim hover:text-white"
        onClick={() => setRows((current) => [...current, { service: "PAC", maxGrams: 300, sameStateCents: 0, otherStateCents: 0 }])}
      >
        Acrescentar faixa
      </button>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button type="submit" disabled={loading} className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50">
        {loading ? "Salvando…" : "Salvar frete"}
      </button>
    </form>
  );
}
