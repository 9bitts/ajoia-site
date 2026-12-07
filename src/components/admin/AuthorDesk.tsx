"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

const field = "mt-2 w-full border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none";

export type AuthorRow = {
  id: string;
  name: string;
  state: string;
  email: string;
  phone: string;
  originZip: string;
  mercadoPagoCollectorId: string;
  mercadoPagoConnected: boolean;
  notes: string;
  active: boolean;
};

function AuthorForm({ author }: { author?: AuthorRow }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const payload = {
      name: String(data.get("name") || ""),
      state: String(data.get("state") || ""),
      email: String(data.get("email") || ""),
      phone: String(data.get("phone") || ""),
      originZip: String(data.get("originZip") || ""),
      notes: String(data.get("notes") || ""),
      active: data.get("active") === "on",
    };
    const res = await fetch(author ? `/api/livraria/autores/${author.id}` : "/api/livraria/autores", {
      method: author ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    setLoading(false);
    if (!res.ok) {
      setError(json?.error || "Não foi possível salvar.");
      return;
    }
    if (!author) event.currentTarget.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3 border border-white/10 p-4 md:grid-cols-2">
      <label className="text-sm text-mist-muted">
        Nome
        <input name="name" required defaultValue={author?.name || ""} className={field} />
      </label>
      <label className="text-sm text-mist-muted">
        UF
        <input name="state" maxLength={2} defaultValue={author?.state || ""} className={field} />
      </label>
      <label className="text-sm text-mist-muted">
        E-mail para aviso de venda
        <input name="email" type="email" defaultValue={author?.email || ""} className={field} />
      </label>
      <label className="text-sm text-mist-muted">
        Telefone
        <input name="phone" defaultValue={author?.phone || ""} className={field} />
      </label>
      <label className="text-sm text-mist-muted">
        CEP de postagem
        <input name="originZip" defaultValue={author?.originZip || ""} className={field} />
      </label>
      {author && (
        <div className="text-sm text-mist-muted md:col-span-2">
          {author.mercadoPagoConnected ? (
            <p>Mercado Pago ligado{author.mercadoPagoCollectorId ? ` · conta ${author.mercadoPagoCollectorId}` : ""}. A venda do livro entra nessa conta.</p>
          ) : (
            <p>Mercado Pago ainda não ligado. Sem isso, o livro deste associado não abre pagamento.</p>
          )}
          <a href={`/api/livraria/mercadopago/conectar?author=${author.id}`} className="mt-2 inline-flex text-white">
            {author.mercadoPagoConnected ? "Trocar a conta Mercado Pago" : "Ligar Mercado Pago"}
          </a>
        </div>
      )}
      <label className="text-sm text-mist-muted md:col-span-2">
        Notas
        <input name="notes" defaultValue={author?.notes || ""} className={field} />
      </label>
      <label className="flex items-center gap-2 text-sm text-mist-muted">
        <input type="checkbox" name="active" defaultChecked={author ? author.active : true} />
        Ativo na livraria
      </label>
      <div className="md:text-right">
        <button type="submit" disabled={loading} className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50">
          {loading ? "Salvando…" : author ? "Atualizar" : "Incluir"}
        </button>
      </div>
      {error && <p className="text-sm text-red-300 md:col-span-2">{error}</p>}
    </form>
  );
}

export function AuthorDesk({ authors }: { authors: AuthorRow[] }) {
  return (
    <div className="mt-8 space-y-4">
      {authors.map((author) => (
        <AuthorForm key={author.id} author={author} />
      ))}
      <div className="pt-6">
        <h2 className="font-display text-2xl text-white">Novo associado</h2>
        <div className="mt-4">
          <AuthorForm />
        </div>
      </div>
    </div>
  );
}
