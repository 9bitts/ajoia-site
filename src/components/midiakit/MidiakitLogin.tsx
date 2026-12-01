"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";

export function MidiakitLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("midiakit@ajoiabrasil.com.br");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const response = await fetch("/api/midiakit/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    setLoading(false);
    if (!response.ok) {
      setError(data?.error || "Não foi possível entrar.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 pb-[max(4rem,env(safe-area-inset-bottom))] pt-[max(4rem,env(safe-area-inset-top))]">
      <BrandLogo size="md" />
      <p className="mt-10 text-[11px] uppercase tracking-[0.22em] text-[#c6a35a]">
        Apresentação comercial
      </p>
      <h1 className="mt-2 font-display text-4xl text-white">Mídia Kit</h1>
      <p className="mt-4 text-sm leading-relaxed text-white/70">
        Entre com o usuário e a senha para abrir o caderno.
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-5">
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-white/55">
            Usuário
          </span>
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-base text-white outline-none focus:border-[#c6a35a]"
          />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-white/55">
            Senha
          </span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-base text-white outline-none focus:border-[#c6a35a]"
          />
        </label>
        {error ? <p className="text-sm text-[#e7b3b3]">{error}</p> : null}
        <button type="submit" className="btn-gold w-full" disabled={loading}>
          {loading ? "Entrando…" : "Entrar"}
        </button>
      </form>

      <Link href="/" className="mt-8 text-sm text-white/60 hover:text-white">
        Voltar ao portal
      </Link>
    </div>
  );
}
