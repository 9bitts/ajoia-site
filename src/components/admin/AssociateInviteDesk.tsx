"use client";

import { useState } from "react";

export function AssociateInviteDesk({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="border border-white/10 px-4 py-4 text-sm">
      <p className="text-mist-muted">
        Este é o único link. Envie para qualquer pessoa que for preencher o cadastro.
      </p>
      <p className="mt-3 break-all text-white">{url}</p>
      <button
        type="button"
        onClick={() => void copy()}
        className="mt-4 border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white hover:border-gold/60"
      >
        {copied ? "Copiado" : "Copiar link"}
      </button>
    </div>
  );
}
