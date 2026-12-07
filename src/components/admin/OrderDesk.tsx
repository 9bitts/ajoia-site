"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

const field = "mt-2 w-full border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none";

type Shipment = {
  id: string;
  authorName: string;
  freightCents: number;
  service: string;
  status: string;
  trackingCode: string;
};

export function OrderDesk({
  orderId,
  isAdmin,
  status,
  shipments,
}: {
  orderId: string;
  isAdmin: boolean;
  status: string;
  shipments: Shipment[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState("");

  async function post(path: string, body?: unknown) {
    setLoading(path);
    setError("");
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    setLoading("");
    if (!res.ok) {
      setError(json?.error || "Não foi possível atualizar o pedido.");
      return;
    }
    router.refresh();
  }

  async function onShip(event: FormEvent<HTMLFormElement>, shipmentId: string) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await post(`/api/livraria/pedidos/${orderId}/envio`, {
      shipmentId,
      status: String(data.get("status") || "ENVIADO"),
      trackingCode: String(data.get("trackingCode") || ""),
    });
  }

  return (
    <div className="mt-8 space-y-4">
      {shipments.map((shipment) => (
        <form key={shipment.id} onSubmit={(event) => onShip(event, shipment.id)} className="grid gap-3 border border-white/10 p-4 md:grid-cols-[1fr_12rem_10rem_auto]">
          <div>
            <p className="text-white">{shipment.authorName}</p>
            <p className="text-xs text-mist-dim">
              {shipment.service} · {shipment.status}
            </p>
          </div>
          <label className="text-sm text-mist-muted">
            Rastreio
            <input name="trackingCode" defaultValue={shipment.trackingCode} className={field} />
          </label>
          <label className="text-sm text-mist-muted">
            Situação
            <select name="status" defaultValue={shipment.status === "PREPARANDO" ? "ENVIADO" : shipment.status} className={field}>
              <option value="ENVIADO">Enviado</option>
              <option value="ENTREGUE">Entregue</option>
            </select>
          </label>
          <button type="submit" disabled={Boolean(loading) || status === "AGUARDANDO_PAGAMENTO" || status === "CANCELADO"} className="btn-primary self-end text-xs uppercase tracking-[0.14em] disabled:opacity-50">
            Registrar
          </button>
        </form>
      ))}
      {isAdmin && (status === "AGUARDANDO_PAGAMENTO" || status === "PAGO") && (
        <div className="flex flex-wrap gap-3">
          {status === "AGUARDANDO_PAGAMENTO" && (
            <button type="button" onClick={() => post(`/api/livraria/pedidos/${orderId}/pago`)} className="btn-ghost text-xs uppercase tracking-[0.14em]">
              Registrar pagamento visto no Mercado Pago
            </button>
          )}
          <button type="button" onClick={() => post(`/api/livraria/pedidos/${orderId}/cancelar`)} className="btn-ghost text-xs uppercase tracking-[0.14em]">
            Cancelar pedido
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
