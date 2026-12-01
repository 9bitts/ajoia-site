"use client";

import { useMemo, useState } from "react";
import { editionHtml, type EditionDraft } from "@/lib/newsletter-edition";

export type NewsletterArticle = {
  id: string;
  title: string;
  dek: string;
  kicker: string;
  author: string;
  dateLabel: string;
  imageUrl: string;
  imageAlt: string;
  articleUrl: string;
};

const fieldClass =
  "mt-2 w-full border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#e8c56b]";

function draftFrom(article: NewsletterArticle, note: string): EditionDraft {
  return {
    subject: article.title,
    previewText: article.dek || article.title,
    kicker: article.kicker,
    headline: article.title,
    lead: article.dek,
    note,
    author: article.author,
    dateLabel: article.dateLabel,
    imageUrl: article.imageUrl,
    imageAlt: article.imageAlt,
    articleUrl: article.articleUrl,
    also: [],
  };
}

export function NewsletterComposer({
  articles,
  confirmedCount,
  resendOn,
}: {
  articles: NewsletterArticle[];
  confirmedCount: number;
  resendOn: boolean;
}) {
  const [query, setQuery] = useState("");
  const [articleId, setArticleId] = useState("");
  const [draft, setDraft] = useState<EditionDraft | null>(null);
  const [also, setAlso] = useState<{ id: string; headline: string }[]>([]);
  const [sending, setSending] = useState<"test" | "list" | "">("");
  const [testEmail, setTestEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const article = articles.find((item) => item.id === articleId) || null;
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const pool = term
      ? articles.filter((item) => item.title.toLowerCase().includes(term))
      : articles;
    return pool.slice(0, 8);
  }, [articles, query]);

  function choose(next: NewsletterArticle) {
    if (draft && article) {
      const base = draftFrom(article, draft.note);
      const edited =
        draft.subject !== base.subject ||
        draft.previewText !== base.previewText ||
        draft.kicker !== base.kicker ||
        draft.headline !== base.headline ||
        draft.lead !== base.lead;
      if (edited && !confirm("Trocar a matéria? O texto editado volta ao da matéria nova.")) return;
    }
    setArticleId(next.id);
    setDraft(draftFrom(next, draft?.note || ""));
    setAlso((current) => current.filter((item) => item.id !== next.id));
    setError("");
    setNotice("");
  }

  function toggleAlso(item: NewsletterArticle) {
    if (item.id === articleId) return;
    setAlso((current) => {
      const exists = current.some((entry) => entry.id === item.id);
      if (exists) return current.filter((entry) => entry.id !== item.id);
      if (current.length >= 3) return current;
      return [...current, { id: item.id, headline: item.title }];
    });
    setError("");
    setNotice("");
  }

  function update(key: keyof EditionDraft, value: string) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  }

  async function send(mode: "test" | "list") {
    if (!article || !draft) return;
    if (also.some((item) => item.headline.trim().length < 3)) {
      setError("Cada leitura extra precisa de um título.");
      return;
    }
    const recipient = testEmail.trim();
    if (mode === "test" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      setError("Informe o e-mail que vai receber o teste.");
      return;
    }
    if (mode === "list") {
      const target =
        confirmedCount === 1 ? "1 pessoa confirmada" : `${confirmedCount} pessoas confirmadas`;
      if (!confirm(`Enviar esta edição para ${target}?`)) return;
    }

    setSending(mode);
    setError("");
    setNotice("");
    const res = await fetch("/api/newsletter/edition", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        articleId: article.id,
        subject: draft.subject,
        previewText: draft.previewText,
        kicker: draft.kicker,
        headline: draft.headline,
        lead: draft.lead,
        note: draft.note,
        also: also.map((item) => ({ articleId: item.id, headline: item.headline })),
        ...(mode === "test" ? { testEmail: recipient } : {}),
      }),
    });
    const json = (await res.json().catch(() => null)) as
      | { error?: string; included?: number; skipped?: number; to?: string; mode?: string }
      | null;
    setSending("");
    if (!res.ok) {
      setError(json?.error || "Não foi possível enviar a edição.");
      return;
    }
    if (mode === "test") {
      setNotice(json?.to ? `Teste enviado para ${json.to}.` : "Teste enviado para o seu e-mail.");
      return;
    }
    const included = json?.included ?? confirmedCount;
    const skipped = json?.skipped ?? 0;
    setNotice(
      skipped
        ? `Edição enviada para ${included}. ${skipped} já tinham saído da lista.`
        : `Edição enviada para ${included}.`
    );
  }

  const previewDraft = draft
    ? {
        ...draft,
        also: also.map((item) => {
          const source = articles.find((entry) => entry.id === item.id);
          return {
            kicker: source?.kicker || "",
            headline: item.headline,
            articleUrl: source?.articleUrl || "#",
          };
        }),
      }
    : null;
  const preview = previewDraft ? editionHtml(previewDraft, "preview") : "";
  const ready = Boolean(article && draft?.subject.trim() && draft.headline.trim() && resendOn);
  const canSend = ready && confirmedCount > 0;

  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl text-white">Enviar uma edição</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Escolha a matéria principal, até três leituras a mais, e veja a prévia. Mande um teste
        para o e-mail que você indicar antes de soltar a edição na lista.
        {resendOn
          ? ""
          : " O envio ainda não sai: falta RESEND_API_KEY."}
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div>
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Matéria
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar pelo título"
              className={fieldClass}
            />
          </label>
          <ul className="mt-3 max-h-56 space-y-1 overflow-auto border border-white/10">
            {visible.length === 0 ? (
              <li className="px-3 py-3 text-sm text-mist-muted">Nenhuma matéria publicada com esse título.</li>
            ) : (
              visible.map((item) => {
                const selected = item.id === articleId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => choose(item)}
                      className={
                        selected
                          ? "w-full px-3 py-2 text-left text-sm text-[#111113] bg-[#e8c56b]"
                          : "w-full px-3 py-2 text-left text-sm text-white hover:bg-white/5"
                      }
                    >
                      <span className="block">{item.title}</span>
                      <span className={selected ? "text-[11px] uppercase tracking-[0.12em]" : "text-[11px] uppercase tracking-[0.12em] text-mist-dim"}>
                        {item.kicker}
                        {item.dateLabel ? ` · ${item.dateLabel}` : ""}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {draft && (
            <div className="mt-6 grid gap-4">
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Assunto
                <input value={draft.subject} onChange={(event) => update("subject", event.target.value)} className={fieldClass} />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Prévia na caixa de entrada
                <input value={draft.previewText} onChange={(event) => update("previewText", event.target.value)} className={fieldClass} />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Chapéu
                <input value={draft.kicker} onChange={(event) => update("kicker", event.target.value)} className={fieldClass} />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Título
                <textarea value={draft.headline} onChange={(event) => update("headline", event.target.value)} rows={2} className={fieldClass} />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Linha fina
                <textarea value={draft.lead} onChange={(event) => update("lead", event.target.value)} rows={4} className={fieldClass} />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Nota da redação
                <textarea value={draft.note} onChange={(event) => update("note", event.target.value)} rows={4} placeholder="Um parágrafo antes da matéria, se quiser." className={fieldClass} />
              </label>
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                  Também nesta edição
                </p>
                <p className="mt-2 text-xs leading-relaxed text-mist-muted">
                  Até três leituras, além da matéria principal.
                </p>
                <ul className="mt-3 space-y-1">
                  {visible
                    .filter((item) => item.id !== article?.id)
                    .map((item) => {
                      const selected = also.some((entry) => entry.id === item.id);
                      const full = also.length >= 3 && !selected;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            disabled={full}
                            onClick={() => toggleAlso(item)}
                            className={
                              selected
                                ? "w-full px-3 py-2 text-left text-sm text-[#111113] bg-[#e8c56b] disabled:opacity-50"
                                : "w-full border border-white/10 px-3 py-2 text-left text-sm text-white hover:bg-white/5 disabled:opacity-40"
                            }
                          >
                            {selected ? "Na edição · " : "Incluir · "}
                            {item.title}
                          </button>
                        </li>
                      );
                    })}
                </ul>
                {also.map((item) => {
                  const source = articles.find((entry) => entry.id === item.id);
                  return (
                  <label key={item.id} className="mt-4 block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                    Título · {source?.title || "leitura"}
                    <input
                      value={item.headline}
                      onChange={(event) =>
                        setAlso((current) =>
                          current.map((entry) =>
                            entry.id === item.id ? { ...entry, headline: event.target.value } : entry
                          )
                        )
                      }
                      className={fieldClass}
                    />
                  </label>
                  );
                })}
              </div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                E-mail do teste
                <input
                  type="email"
                  value={testEmail}
                  onChange={(event) => setTestEmail(event.target.value)}
                  placeholder="caixa@email.com"
                  className={fieldClass}
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={!ready || Boolean(sending)}
                  onClick={() => void send("test")}
                  className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white hover:border-[#e8c56b] disabled:opacity-50"
                >
                  {sending === "test" ? "Enviando teste…" : "Enviar teste"}
                </button>
                <button
                  type="button"
                  disabled={!canSend || Boolean(sending)}
                  onClick={() => void send("list")}
                  className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
                >
                  {sending === "list"
                    ? "Enviando…"
                    : confirmedCount === 1
                      ? "Enviar para 1 inscrito"
                      : `Enviar para ${confirmedCount} inscritos`}
                </button>
              </div>
              {!resendOn && <p className="text-sm text-amber-200">Falta a chave do Resend para enviar.</p>}
              {confirmedCount === 0 && (
                <p className="text-sm text-mist-muted">Ainda não há inscrição confirmada.</p>
              )}
              {error && <p className="text-sm text-red-300">{error}</p>}
              {notice && <p className="text-sm text-emerald-300">{notice}</p>}
            </div>
          )}
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Prévia do e-mail</p>
          {draft ? (
            <iframe
              title="Prévia da newsletter"
              sandbox=""
              srcDoc={preview}
              className="mt-3 h-[720px] w-full border border-white/10 bg-[#f3efe6]"
            />
          ) : (
            <p className="mt-3 border border-white/10 px-4 py-8 text-sm text-mist-muted">
              Escolha uma matéria para ver como o e-mail chega.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
