"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDateTimeLong, saoPauloDay } from "@/lib/format";
import { weightedLength } from "@/lib/social/copy";

export type XDeskItem = {
  id: string;
  slug: string;
  title: string;
  authorName: string;
  imageUrl: string | null;
  imageAlt: string;
  publishedAt: string;
  updatedAt: string;
  artUrl: string;
  caption: string;
  last: {
    ok: boolean;
    url: string | null;
    error: string | null;
    at: string;
  } | null;
};

function when(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function downloadHref(artUrl: string) {
  return `${artUrl}${artUrl.includes("?") ? "&" : "?"}baixar=1`;
}

function dayLabel(iso: string) {
  const day = saoPauloDay(iso);
  const today = saoPauloDay(new Date().toISOString());
  if (day === today) return "Hoje";
  return new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function XDesk({
  items,
  connected,
  accountName,
}: {
  items: XDeskItem[];
  connected: boolean;
  accountName: string | null;
}) {
  const router = useRouter();
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((item) => [item.id, item.caption])),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [fails, setFails] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);

  async function copyText(id: string, fallback: string) {
    const text = texts[id] || fallback;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      window.setTimeout(() => setCopied((current) => (current === id ? null : current)), 1800);
    } catch {
      setFails((current) => ({ ...current, [id]: "Não foi possível copiar o texto." }));
    }
  }

  async function publish(id: string, fallback: string, confirm = false) {
    setBusy(id);
    setNotes((current) => ({ ...current, [id]: "" }));
    setFails((current) => ({ ...current, [id]: "" }));
    try {
      const res = await fetch("/api/admin/x/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: id,
          text: texts[id] || fallback,
          confirm,
        }),
      });
      const json = await res.json();
      if (res.status === 409 && json.needsConfirm) {
        const again = window.confirm("Esta matéria já foi publicada no X. Publicar outra vez?");
        if (again) await publish(id, fallback, true);
        return;
      }
      if (!res.ok) throw new Error(json.error || "Não publicou");
      setNotes((current) => ({ ...current, [id]: "Publicado." }));
      router.refresh();
    } catch (error) {
      setFails((current) => ({
        ...current,
        [id]: error instanceof Error ? error.message : "Não publicou",
      }));
    } finally {
      setBusy(null);
    }
  }

  if (items.length === 0) {
    return (
      <p className="mt-8 text-sm leading-relaxed text-mist-muted">
        Nenhuma matéria publicada entra nesta sessão ainda. Quando uma matéria for ao ar, a arte e a
        chamada aparecem aqui.
      </p>
    );
  }

  let lastDay = "";

  return (
    <div className="mt-8 space-y-10">
      {items.map((item) => {
        const day = saoPauloDay(item.publishedAt);
        const showDay = day !== lastDay;
        lastDay = day;
        const locked = busy !== null;
        const missingCover = !item.imageUrl;
        const text = texts[item.id] ?? item.caption;
        const count = weightedLength(text);
        const over = count > 280;
        return (
          <section key={item.id}>
            {showDay && (
              <p className="mb-4 text-[11px] uppercase tracking-[0.18em] text-mist-dim">
                {dayLabel(item.publishedAt)}
              </p>
            )}
            <article className="border border-white/10 p-4 sm:p-5">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                <div className="w-full max-w-[420px] shrink-0">
                  <div className="aspect-video overflow-hidden border border-white/10 bg-black/40">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.artUrl}
                      alt={item.imageAlt || item.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                    {formatDateTimeLong(item.publishedAt)}
                  </p>
                  <h2 className="mt-2 font-display text-2xl leading-tight text-white">{item.title}</h2>
                  <p className="mt-1 text-sm text-mist-muted">{item.authorName}</p>
                  <label className="mt-5 block">
                    <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                      Chamada
                    </span>
                    <textarea
                      value={text}
                      onChange={(event) =>
                        setTexts((current) => ({ ...current, [item.id]: event.target.value }))
                      }
                      rows={4}
                      maxLength={500}
                      className="mt-2 w-full border border-white/15 bg-black/40 px-3 py-3 text-sm leading-relaxed text-white outline-none focus:border-mist/50"
                    />
                  </label>
                  <p className={`mt-2 text-xs ${over ? "text-amber-200" : "text-mist-dim"}`}>
                    {count} / 280 com o link contando 23
                  </p>
                  {missingCover && (
                    <p className="mt-3 text-sm text-amber-100">
                      Esta matéria está sem foto de capa. Inclua a capa na matéria para postar e
                      baixar a arte.
                    </p>
                  )}
                  {item.last?.ok && (
                    <p className="mt-3 text-xs text-emerald-300">
                      No ar desde {when(item.last.at)}
                      {item.last.url ? (
                        <>
                          {" "}
                          <a
                            href={item.last.url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline"
                          >
                            abrir
                          </a>
                        </>
                      ) : null}
                    </p>
                  )}
                  {item.last && !item.last.ok && item.last.error && (
                    <p className="mt-3 text-xs text-red-300">{item.last.error}</p>
                  )}
                  {notes[item.id] && <p className="mt-3 text-xs text-emerald-300">{notes[item.id]}</p>}
                  {fails[item.id] && <p className="mt-3 text-xs text-red-300">{fails[item.id]}</p>}
                  {copied === item.id && (
                    <p className="mt-3 text-xs text-emerald-300">Texto copiado.</p>
                  )}
                  <div className="mt-5 flex flex-wrap gap-2">
                    {connected ? (
                      <button
                        type="button"
                        disabled={locked || missingCover || over}
                        onClick={() => void publish(item.id, item.caption)}
                        className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
                      >
                        {busy === item.id ? "Publicando…" : "Postar diretamente"}
                      </button>
                    ) : (
                      <Link
                        href="/admin/redes"
                        className="btn-primary text-xs uppercase tracking-[0.14em]"
                      >
                        Conectar em Redes
                      </Link>
                    )}
                    {missingCover ? (
                      <span className="border border-white/10 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                        Baixar imagem
                      </span>
                    ) : (
                      <a
                        href={downloadHref(item.artUrl)}
                        download={`x-${item.slug}.jpg`}
                        className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist hover:border-mist/50 hover:text-white"
                      >
                        Baixar imagem
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyText(item.id, item.caption)}
                      className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist hover:border-mist/50 hover:text-white"
                    >
                      Copiar texto
                    </button>
                    <Link
                      href={`/admin/artigos/${item.id}`}
                      className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist hover:border-mist/50 hover:text-white"
                    >
                      Abrir matéria
                    </Link>
                  </div>
                  {connected && accountName && (
                    <p className="mt-3 text-xs text-mist-dim">Publica em @{accountName}.</p>
                  )}
                </div>
              </div>
            </article>
          </section>
        );
      })}
    </div>
  );
}
