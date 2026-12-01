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
  const [sending, setSending] = useState(false);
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
    setError("");
    setNotice("");
  }

  function update(key: keyof EditionDraft, value: string) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  }

  async function send() {
    if (!article || !draft) return;
    const target =
      confirmedCount === 1 ? "1 pessoa confirmada" : `${confirmedCount} pessoas confirmadas`;
    if (!confirm(`Enviar esta edição para ${target}?`)) return;

    setSending(true);
    setError("");
    setNotice("");
    const res = await fetch("/api/newsletter/edition", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        articleId: article.id,
        subject: draft.subject,
        previewText: draft.previewText,
        kicker: draft.kicker,
        headline: draft.headline,
        lead: draft.lead,
        note: draft.note,
      }),
    });
    const json = (await res.json().catch(() => null)) as
      | { error?: string; included?: number; skipped?: number }
      | null;
    setSending(false);
    if (!res.ok) {
      setError(json?.error || "Não foi possível enviar a edição.");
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

  const preview = draft ? editionHtml(draft, "preview") : "";
  const canSend = Boolean(article && draft?.subject.trim() && draft.headline.trim() && resendOn && confirmedCount > 0);

  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl text-white">Enviar uma matéria</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mist-muted">
        Escolha uma matéria publicada, ajuste o texto e veja a prévia. O envio vai para quem
        confirmou a inscrição.
        {resendOn
          ? ""
          : " A cópia para o Resend ainda não sai: falta RESEND_API_KEY."}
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
              <button
                type="button"
                disabled={!canSend || sending}
                onClick={() => void send()}
                className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50"
              >
                {sending
                  ? "Enviando…"
                  : confirmedCount === 1
                    ? "Enviar para 1 inscrito"
                    : `Enviar para ${confirmedCount} inscritos`}
              </button>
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
