"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CampaignBodyEditor } from "@/components/admin/CampaignBodyEditor";
import { CampaignEmailPreview } from "@/components/admin/CampaignEmailPreview";
import { analyzeCampaignCsv, CAMPAIGN_CSV_SAMPLE } from "@/lib/campaign-mail";
import type { CampaignStats } from "@/lib/campaigns";

const fieldClass =
  "mt-2 w-full border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#e8c56b]";

const STATUS: Record<string, string> = {
  DRAFT: "Rascunho",
  SENDING: "Enviando",
  PAUSED: "Pausada",
  DONE: "Concluída",
  PENDING: "Pendente",
  SEND_FAILED: "Falhou",
  SENT: "Enviado",
  OPENED: "Aberto",
  CLICKED: "Clicou",
  BOUNCED: "Devolvido",
  COMPLAINED: "Spam",
  OPTED_OUT: "Saiu",
  SUPPRESSED: "Bloqueado",
};

type Campaign = {
  id: string;
  name: string;
  subject: string;
  preheader: string | null;
  bodyHtml: string;
  destinationUrl: string | null;
  legalBasis: string;
  listSource: string | null;
  audienceMode: string;
  status: string;
  batchSize: number;
  dailyCap: number;
  sendWindowStart: number;
  sendWindowEnd: number;
  autoContinue: boolean;
  abSubject: string | null;
  abSampleSize: number;
  abWinner: string | null;
  fromName: string | null;
  replyTo: string | null;
  lastError: string | null;
  lastErrorLabel: string;
  batchLockAt: string | null;
  scheduledBatchAt: string | null;
};

type Recipient = {
  id: string;
  email: string;
  name: string | null;
  status: string;
  sentAt: string | null;
  openedAt: string | null;
  clickedAt: string | null;
  errorMessage: string | null;
  subjectVariant: string | null;
  attemptCount: number;
};

const FILTERS = ["", "PENDING", "SENT", "OPENED", "CLICKED", "SEND_FAILED", "BOUNCED", "COMPLAINED", "OPTED_OUT", "SUPPRESSED"];

function when(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function CampaignDesk({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [stats, setStats] = useState<CampaignStats | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState({ name: "", subject: "", preheader: "", body: "", destinationUrl: "", fromName: "", replyTo: "" });
  const [csvText, setCsvText] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const editing = useRef(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (query.trim()) params.set("q", query.trim());
    if (page > 1) params.set("page", String(page));
    const res = await fetch(`/api/admin/campanhas/${campaignId}?${params}`);
    const json = (await res.json().catch(() => null)) as
      | { campaign?: Campaign; stats?: CampaignStats; recipients?: Recipient[]; pages?: number; error?: string }
      | null;
    if (!res.ok || !json?.campaign || !json.stats) {
      setError(json?.error || "Não foi possível abrir a campanha.");
      return;
    }
    setCampaign(json.campaign);
    setStats(json.stats);
    setRecipients(json.recipients || []);
    setPages(json.pages || 1);
    if (editing.current) return;
    setDraft({
      name: json.campaign.name,
      subject: json.campaign.subject,
      preheader: json.campaign.preheader || "",
      body: json.campaign.bodyHtml.replace(/<br\s*\/?>/gi, "\n"),
      destinationUrl: json.campaign.destinationUrl || "",
      fromName: json.campaign.fromName || "",
      replyTo: json.campaign.replyTo || "",
    });
  }, [campaignId, page, query, status]);

  useEffect(() => {
    const saved = window.localStorage.getItem("ajoia.campaignTestEmail");
    if (saved) setTestEmail(saved);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (campaign?.status !== "SENDING") return;
    const timer = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(timer);
  }, [campaign?.status, load]);

  const pendingLeft = (stats?.pending ?? 0) + (stats?.sendFailed ?? 0);
  const autoContinue = Boolean(campaign?.autoContinue);
  const campaignStatus = campaign?.status ?? "";
  const batchLockAt = campaign?.batchLockAt ?? null;
  const scheduledBatchAt = campaign?.scheduledBatchAt ?? null;

  useEffect(() => {
    if (!autoContinue || campaignStatus !== "SENDING" || batchLockAt) return;
    if (pendingLeft === 0) return;
    const due = !scheduledBatchAt || new Date(scheduledBatchAt).getTime() <= Date.now();
    if (!due) return;
    const timer = window.setTimeout(() => {
      void fetch(`/api/admin/campanhas/${campaignId}/lote`, { method: "POST" }).finally(() => {
        void load();
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [autoContinue, campaignStatus, batchLockAt, scheduledBatchAt, pendingLeft, campaignId, load]);

  async function run(path: string, silent = false, body?: object) {
    setBusy(path);
    if (!silent) {
      setError("");
      setNotice("");
    }
    const res = await fetch(`/api/admin/campanhas/${campaignId}/${path}`, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as { error?: string; message?: string; id?: string; to?: string; imported?: number; skippedSuppressed?: number; skippedDuplicate?: number } | null;
    setBusy("");
    if (path === "duplicar" && json?.id) {
      router.push(`/admin/campanhas/${json.id}`);
      return;
    }
    if (!res.ok) {
      if (!silent) setError(json?.error || json?.message || "Não foi possível concluir.");
    } else if (json?.message) setNotice(json.message);
    else if (json?.to) setNotice(`Teste enviado para ${json.to}.`);
    else if (typeof json?.imported === "number") {
      setNotice(
        `${json.imported} incluídos. ${json.skippedDuplicate || 0} já estavam. ${json.skippedSuppressed || 0} bloqueados.`,
      );
      setCsvText("");
    }
    await load();
  }

  async function saveEdit() {
    setBusy("salvar");
    setError("");
    const res = await fetch(`/api/admin/campanhas/${campaignId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: draft.name,
        subject: draft.subject,
        preheader: draft.preheader || null,
        bodyHtml: draft.body,
        destinationUrl: draft.destinationUrl || null,
        fromName: draft.fromName || null,
        replyTo: draft.replyTo || null,
      }),
    });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    setBusy("");
    if (!res.ok) {
      setError(json?.error || "Não foi possível salvar.");
      return;
    }
    editing.current = false;
    setEdit(false);
    setNotice("Campanha atualizada.");
    await load();
  }

  async function remove() {
    if (!confirm("Apagar esta campanha e o registro de quem recebeu?")) return;
    const res = await fetch(`/api/admin/campanhas/${campaignId}`, { method: "DELETE" });
    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(json?.error || "Não foi possível apagar.");
      return;
    }
    router.push("/admin/campanhas");
  }

  function onCsv(file: File) {
    if (file.size > 1_500_000) {
      setError("O arquivo passou de 1,5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ""));
      setError("");
    };
    reader.readAsText(file);
  }

  const analysis = csvText ? analyzeCampaignCsv(csvText) : null;
  const locked = campaign?.status === "SENDING" || campaign?.status === "DONE";

  if (!campaign || !stats) {
    return <p className="text-sm text-mist-muted">{error || "Abrindo a campanha…"}</p>;
  }

  const numbers = [
    ["Lista", stats.total],
    ["Pendentes", stats.pending],
    ["Enviados", stats.sent],
    ["Abertos", `${stats.opened}${stats.sent ? ` · ${stats.openRate}%` : ""}`],
    ["Cliques", `${stats.clicked}${stats.sent ? ` · ${stats.clickRate}%` : ""}`],
    ["Falhas", stats.sendFailed],
    ["Devolvidos", stats.bounced],
    ["Spam", stats.complained],
    ["Saíram", stats.optedOut],
    ["Bloqueados", stats.suppressed],
  ];

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">
        <Link href="/admin/campanhas" className="hover:text-white">
          Campanhas
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-white">{campaign.name}</h1>
          <p className="mt-2 text-sm text-mist-muted">
            {STATUS[campaign.status] || campaign.status}
            {campaign.listSource ? ` · ${campaign.listSource}` : ""}
            {campaign.legalBasis === "CONSENT" ? " · consentimento" : " · interesse legítimo"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {campaign.status !== "PAUSED" && campaign.status !== "DONE" && (
            <button type="button" disabled={Boolean(busy)} onClick={() => void run("lote")} className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50">
              {busy === "lote" ? "Enviando lote…" : "Enviar lote"}
            </button>
          )}
          {campaign.status === "SENDING" && (
            <button type="button" disabled={Boolean(busy)} onClick={() => void run("pausar")} className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white">
              Pausar
            </button>
          )}
          {campaign.status === "PAUSED" && (
            <button type="button" disabled={Boolean(busy)} onClick={() => void run("retomar")} className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white">
              Retomar
            </button>
          )}
          <a href={`/api/admin/campanhas/${campaign.id}/exportar`} className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white">
            Exportar
          </a>
          <button type="button" disabled={Boolean(busy)} onClick={() => void run("duplicar")} className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white">
            Duplicar
          </button>
          {campaign.status !== "SENDING" && (
            <button type="button" onClick={() => void remove()} className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-red-300">
              Apagar
            </button>
          )}
        </div>
      </div>

      {campaign.lastErrorLabel && <p className="mt-4 text-sm text-amber-200">{campaign.lastErrorLabel}</p>}
      {campaign.scheduledBatchAt && campaign.status === "SENDING" && (
        <p className="mt-2 text-sm text-mist-muted">Próximo lote previsto para {when(campaign.scheduledBatchAt)}.</p>
      )}
      {error && <p className="mt-4 text-sm text-red-300">{error}</p>}
      {notice && <p className="mt-4 text-sm text-emerald-300">{notice}</p>}

      <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {numbers.map(([label, value]) => (
          <div key={label} className="border border-white/10 px-3 py-3">
            <dt className="text-[11px] uppercase tracking-[0.14em] text-mist-dim">{label}</dt>
            <dd className="mt-1 text-lg text-white">{value}</dd>
          </div>
        ))}
      </dl>

      {campaign.abSubject && (
        <section className="mt-8 border border-white/10 p-4">
          <h2 className="font-display text-2xl text-white">Teste de assunto</h2>
          <p className="mt-2 text-sm text-mist-muted">
            A: {stats.ab.sentA} enviados, {stats.ab.openedA} abertos. B: {stats.ab.sentB} enviados, {stats.ab.openedB} abertos.
            {campaign.abWinner ? ` Vencedor: ${campaign.abWinner}.` : ` Amostra de ${campaign.abSampleSize}.`}
          </p>
          <p className="mt-2 text-sm text-white">A · {campaign.subject}</p>
          <p className="text-sm text-white">B · {campaign.abSubject}</p>
          {!campaign.abWinner && (
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => void run("vencedor", false, { winner: "A" })} className="border border-white/20 px-4 py-2 text-xs uppercase tracking-[0.14em] text-white">
                Seguir com A
              </button>
              <button type="button" onClick={() => void run("vencedor", false, { winner: "B" })} className="border border-white/20 px-4 py-2 text-xs uppercase tracking-[0.14em] text-white">
                Seguir com B
              </button>
            </div>
          )}
        </section>
      )}

      <section className="mt-10 grid gap-8 lg:grid-cols-2">
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl text-white">Carta</h2>
            {!locked && (
              <button
                type="button"
                onClick={() =>
                  setEdit((value) => {
                    editing.current = !value;
                    return !value;
                  })
                }
                className="text-xs uppercase tracking-[0.14em] text-mist-muted hover:text-white"
              >
                {edit ? "Ver prévia" : "Editar"}
              </button>
            )}
          </div>
          {edit && !locked ? (
            <div className="mt-4 space-y-4">
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Nome interno
                <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className={fieldClass} />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Assunto
                <input value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} className={fieldClass} />
              </label>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Pré-cabeçalho
                <input value={draft.preheader} onChange={(event) => setDraft({ ...draft, preheader: event.target.value })} className={fieldClass} />
              </label>
              <CampaignBodyEditor value={draft.body} onChange={(body) => setDraft({ ...draft, body })} />
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Link de destino
                <input value={draft.destinationUrl} onChange={(event) => setDraft({ ...draft, destinationUrl: event.target.value })} className={fieldClass} />
              </label>
              <button type="button" disabled={busy === "salvar"} onClick={() => void saveEdit()} className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50">
                Salvar
              </button>
            </div>
          ) : (
            <div className="mt-4">
              <CampaignEmailPreview
                subject={campaign.subject}
                body={campaign.bodyHtml}
                preheader={campaign.preheader || ""}
                destinationUrl={campaign.destinationUrl || ""}
                fromName={campaign.fromName || ""}
              />
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="block min-w-48 flex-1 text-[11px] uppercase tracking-[0.16em] text-mist-dim">
              E-mail do teste
              <input value={testEmail} onChange={(event) => setTestEmail(event.target.value)} className={fieldClass} />
            </label>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => {
                window.localStorage.setItem("ajoia.campaignTestEmail", testEmail.trim());
                void run("teste", false, { email: testEmail.trim() });
              }}
              className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white"
            >
              Enviar teste
            </button>
          </div>
        </div>

        <div>
          <h2 className="font-display text-2xl text-white">Quem recebe</h2>
          <p className="mt-2 text-sm leading-relaxed text-mist-muted">
            Lote de {campaign.batchSize}, teto de {campaign.dailyCap} por dia, das {campaign.sendWindowStart}h às {campaign.sendWindowEnd}h.
            Quem saiu, devolveu ou marcou spam não entra de novo.
          </p>
          {!locked && (
            <div className="mt-4 space-y-3">
              <button type="button" disabled={Boolean(busy)} onClick={() => void run("lista")} className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white">
                {busy === "lista" ? "Incluindo a lista…" : "Incluir a newsletter confirmada"}
              </button>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
                Arquivo CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) onCsv(file);
                  }}
                  className="mt-2 block text-sm text-mist-muted"
                />
              </label>
              {analysis && (
                <p className="text-sm text-mist-muted">
                  {analysis.total} e-mails válidos, {analysis.invalid} linhas inválidas, {analysis.duplicateInFile} repetidos no arquivo.
                </p>
              )}
              {csvText && (
                <button type="button" disabled={Boolean(busy)} onClick={() => void run("importar", false, { csv: csvText })} className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50">
                  Incluir arquivo
                </button>
              )}
              <p className="text-xs text-mist-dim">Cabeçalho esperado: {CAMPAIGN_CSV_SAMPLE.split("\n")[0]}. Vírgula ou ponto e vírgula.</p>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <button
                key={item || "todas"}
                type="button"
                onClick={() => {
                  setStatus(item);
                  setPage(1);
                }}
                className={item === status ? "desk-filter is-active" : "desk-filter"}
              >
                {item ? STATUS[item] : "Todas"}
              </button>
            ))}
          </div>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Buscar e-mail"
            className={`${fieldClass} mt-4`}
          />
          <ul className="mt-4 space-y-2">
            {recipients.length === 0 ? (
              <li className="text-sm text-mist-muted">Ninguém nesta vista.</li>
            ) : (
              recipients.map((person) => (
                <li key={person.id} className="border border-white/10 px-3 py-3 text-sm">
                  <p className="text-white">{person.name ? `${person.name} · ${person.email}` : person.email}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                    {STATUS[person.status] || person.status}
                    {person.subjectVariant ? ` · assunto ${person.subjectVariant}` : ""}
                    {person.sentAt ? ` · enviado ${when(person.sentAt)}` : ""}
                    {person.openedAt ? " · abriu" : ""}
                    {person.clickedAt ? " · clicou" : ""}
                  </p>
                  {person.errorMessage && <p className="mt-1 text-xs text-amber-200">{person.errorMessage}</p>}
                </li>
              ))
            )}
          </ul>
          {pages > 1 && (
            <div className="desk-pager mt-4">
              {page > 1 && (
                <button type="button" onClick={() => setPage((value) => value - 1)}>
                  Anterior
                </button>
              )}
              <span className="px-1 text-mist-dim">
                Página {page} de {pages}
              </span>
              {page < pages && (
                <button type="button" onClick={() => setPage((value) => value + 1)}>
                  Próxima
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
