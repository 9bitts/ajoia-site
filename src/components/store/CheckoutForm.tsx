"use client";

import { FormEvent, useState } from "react";
import { CartView } from "@/components/store/CartView";
import { readCart, writeCart } from "@/lib/store-cart";
import { formatCents } from "@/lib/store-format";

const field =
  "mt-2 w-full border border-[var(--line)] bg-transparent px-4 py-3 text-[var(--text)] outline-none";

type Quote = {
  freightCents: number;
  totalCents: number;
  subtotalCents: number;
  source: "correios" | "tabela";
  address?: { city: string; state: string; line: string } | null;
  shipments: Array<{ authorName: string; freightCents: number; service: string }>;
};

export function CheckoutForm() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [line, setLine] = useState("");
  const [service, setService] = useState<"PAC" | "SEDEX">("PAC");

  async function quoteFreight(zip: string, uf: string, chosen = service) {
    const digits = zip.replace(/\D/g, "");
    if (digits.length !== 8) return;
    const lines = readCart();
    if (!lines.length) return;
    const res = await fetch("/api/livraria/frete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zip: digits, state: uf, service: chosen, lines }),
    });
    const json = (await res.json().catch(() => null)) as (Quote & { error?: string }) | null;
    if (!res.ok || !json || json.error) {
      setQuote(null);
      setError(json?.error || "Não foi possível calcular o frete.");
      return;
    }
    setError("");
    if (json.address?.city) setCity(json.address.city);
    if (json.address?.state) setState(json.address.state);
    if (json.address?.line) setLine((current) => current || json.address?.line || "");
    setQuote(json);
  }

  async function onZip(zip: string) {
    await quoteFreight(zip, state);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const lines = readCart();
    const res = await fetch("/api/livraria/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: String(data.get("name") || ""),
        email: String(data.get("email") || ""),
        phone: String(data.get("phone") || ""),
        zip: String(data.get("zip") || ""),
        line: String(data.get("line") || line),
        city: String(data.get("city") || city),
        state: String(data.get("state") || state),
        service,
        lines,
      }),
    });
    const json = (await res.json().catch(() => null)) as {
      url?: string;
      code?: string;
      error?: string;
      payments?: Array<{ url: string }>;
    } | null;
    setLoading(false);
    if (!res.ok || !json?.url || !json.code) {
      setError(json?.error || "Não foi possível abrir o pagamento.");
      return;
    }
    writeCart([]);
    window.location.href = (json.payments?.length || 0) > 1 ? `/livraria/pedido/${json.code}` : json.url;
  }

  return (
    <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
      <form className="space-y-4" onSubmit={onSubmit}>
        <p className="text-sm leading-relaxed text-mist-muted">
          Cada associado recebe o pagamento na própria conta Mercado Pago. Se a sacola tiver mais de um, o pagamento abre em etapas. A obra impressa segue com quem a vendeu, pelos Correios.
        </p>
        <label className="block text-sm text-mist-muted">
          Nome
          <input name="name" required autoComplete="name" className={field} />
        </label>
        <label className="block text-sm text-mist-muted">
          E-mail
          <input name="email" required type="email" autoComplete="email" className={field} />
        </label>
        <label className="block text-sm text-mist-muted">
          Telefone
          <input name="phone" autoComplete="tel" className={field} />
        </label>
        <label className="block text-sm text-mist-muted">
          CEP
          <input
            name="zip"
            required
            autoComplete="postal-code"
            inputMode="numeric"
            className={field}
            onBlur={(event) => void onZip(event.target.value)}
          />
        </label>
        <label className="block text-sm text-mist-muted">
          Endereço
          <input name="line" required autoComplete="street-address" value={line} onChange={(event) => setLine(event.target.value)} className={field} />
        </label>
        <div className="grid gap-4 sm:grid-cols-[1fr_6rem]">
          <label className="block text-sm text-mist-muted">
            Cidade
            <input name="city" required autoComplete="address-level2" value={city} onChange={(event) => setCity(event.target.value)} className={field} />
          </label>
          <label className="block text-sm text-mist-muted">
            UF
            <input
              name="state"
              required
              autoComplete="address-level1"
              maxLength={2}
              value={state}
              onChange={(event) => setState(event.target.value.toUpperCase())}
              onBlur={(event) => {
                const zip = String(new FormData(event.currentTarget.form || undefined).get("zip") || "");
                void quoteFreight(zip, event.target.value);
              }}
              className={field}
            />
          </label>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm text-mist-muted">Frete</legend>
          {(["PAC", "SEDEX"] as const).map((option) => (
            <label key={option} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="service"
                value={option}
                checked={service === option}
                onChange={() => {
                  setService(option);
                  const form = document.querySelector("form");
                  const zip = form ? String(new FormData(form).get("zip") || "") : "";
                  void quoteFreight(zip, state, option);
                }}
              />
              {option}
            </label>
          ))}
        </fieldset>
        {quote && (
          <div className="border border-[var(--line)] p-4 text-sm">
            <p>Obras {formatCents(quote.subtotalCents)}</p>
            <p>Frete {formatCents(quote.freightCents)}</p>
            <p className="mt-2 font-display text-2xl text-[var(--text)]">Total {formatCents(quote.totalCents)}</p>
            {quote.source === "tabela" && (
              <p className="mt-2 text-xs text-mist-muted">
                Tabela da livraria, até o contrato dos Correios. O desconto combinado entra quando a associação informar o percentual.
              </p>
            )}
            {quote.shipments.length > 1 && (
              <ul className="mt-3 space-y-1 text-xs text-mist-muted">
                {quote.shipments.map((shipment) => (
                  <li key={shipment.authorName}>
                    {shipment.authorName}: {formatCents(shipment.freightCents)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50">
          {loading ? "Abrindo o Mercado Pago…" : "Pagar"}
        </button>
      </form>
      <div>
        <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Sacola</p>
        <CartView showCheckoutLink={false} />
      </div>
    </div>
  );
}
