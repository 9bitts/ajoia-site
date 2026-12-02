"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CampaignBodyEditor } from "@/components/admin/CampaignBodyEditor";
import { CampaignEmailPreview } from "@/components/admin/CampaignEmailPreview";
import { CAMPAIGN_CSV_SAMPLE, batchMinutes } from "@/lib/campaign-mail";

const fieldClass =
  "mt-2 w-full border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#e8c56b]";

const DEFAULT_BODY = "Olá {{nome}},\n\n# Um título\n\nO texto da carta fica aqui, em parágrafos curtos.\n\n{{link}}\n\nAjoia Brasil";

type Template = {
  id: string;
  name: string;
  subject: string;
  preheader: string | null;
  bodyHtml: string;
  destinationUrl: string | null;
};

export function CampaignComposer() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [preheader, setPreheader] = useState("");
  const [body, setBody] = useState(DEFAULT_BODY);
  const [destinationUrl, setDestinationUrl] = useState("");
  const [fromName, setFromName] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [legalBasis, setLegalBasis] = useState<"CONSENT" | "LEGITIMATE_INTEREST">("CONSENT");
  const [listSource, setListSource] = useState("");
  const [audienceMode, setAudienceMode] = useState<"LISTA" | "CSV">("LISTA");
  const [batchSize, setBatchSize] = useState(40);
  const [dailyCap, setDailyCap] = useState(400);
  const [windowStart, setWindowStart] = useState(8);
  const [windowEnd, setWindowEnd] = useState(19);
  const [autoContinue, setAutoContinue] = useState(false);
  const [abSubject, setAbSubject] = useState("");
  const [abSampleSize, setAbSampleSize] = useState(0);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [audience, setAudience] = useState<{ confirmed: number; reachable: number; suppressed: number } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const saved = window.localStorage.getItem("ajoia.campaignTestEmail");
    if (saved) setTestEmail(saved);
    void fetch("/api/admin/campanhas/modelos")
      .then((res) => res.json())
      .then((data: { templates?: Template[] }) => {
        if (Array.isArray(data.templates)) setTemplates(data.templates);
      })
      .catch(() => undefined);
    void fetch("/api/admin/campanhas/audiencia")
      .then((res) => res.json())
      .then((data: { confirmed?: number; reachable?: number; suppressed?: number }) => {
        if (typeof data.confirmed === "number") {
          setAudience({
            confirmed: data.confirmed,
            reachable: data.reachable ?? data.confirmed,
            suppressed: data.suppressed ?? 0,
          });
        }
      })
      .catch(() => undefined);
  }, []);

  const minutes = batchMinutes(batchSize);

  function payload() {
    return {
      name: name.trim(),
      subject: subject.trim(),
      bodyHtml: body,
      preheader: preheader.trim() || null,
      destinationUrl: destinationUrl.trim() || null,
      legalBasis: audienceMode === "LISTA" ? "CONSENT" : legalBasis,
      listSource: listSource.trim() || (audienceMode === "LISTA" ? "Newsletter confirmada" : null),
      audienceMode,
      batchSize,
      dailyCap,
      sendWindowStart: windowStart,
      sendWindowEnd: windowEnd,
      autoContinue,
      abSubject: abSubject.trim() || null,
      abSampleSize: abSubject.trim() ? abSampleSize : 0,
      fromName: fromName.trim() || null,
      replyTo: replyTo.trim() || null,
    };
  }

  function applyTemplate(id: string) {
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    setSubject(template.subject);
    setPreheader(template.preheader || "");
    setBody(template.bodyHtml.replace(/<br\s*\/?>/gi, "\n"));
    setDestinationUrl(template.destinationUrl || "");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/admin/campanhas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload()),
    });
    const json = (await res.json().catch(() => null)) as { id?: string; error?: string } | null;
    setSaving(false);
    if (!res.ok || !json?.id) {
      setError(json?.error || "Não foi possível criar a campanha.");
      return;
    }
    router.push(`/admin/campanhas/${json.id}`);
  }

  async function sendTest() {
    if (!subject.trim() || !body.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail.trim())) {
      setError("Informe o assunto, o texto e o e-mail do teste.");
      return;
    }
    setTesting(true);
    setError("");
    setNotice("");
    window.localStorage.setItem("ajoia.campaignTestEmail", testEmail.trim());
    const res = await fetch("/api/admin/campanhas/teste", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload(), email: testEmail.trim() }),
    });
    const json = (await res.json().catch(() => null)) as { error?: string; to?: string } | null;
    setTesting(false);
    if (!res.ok) {
      setError(json?.error || "Não foi possível enviar o teste.");
      return;
    }
    setNotice(json?.to ? `Teste enviado para ${json.to}.` : "Teste enviado.");
  }

  async function saveTemplate() {
    if (!templateName.trim()) {
      setError("Dê um nome ao modelo.");
      return;
    }
    setError("");
    const res = await fetch("/api/admin/campanhas/modelos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: templateName.trim(),
        subject: subject.trim(),
        bodyHtml: body,
        preheader: preheader.trim() || null,
        destinationUrl: destinationUrl.trim() || null,
      }),
    });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setError(json?.error || "Não foi possível guardar o modelo.");
      return;
    }
    setNotice("Modelo guardado.");
    setTemplateName("");
  }

  return (
    <form onSubmit={(event) => void save(event)} className="mt-8 grid gap-8 lg:grid-cols-2">
      <div className="space-y-5">
        {templates.length > 0 && (
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Modelo
            <select className={fieldClass} defaultValue="" onChange={(event) => applyTemplate(event.target.value)}>
              <option value="">Começar em branco</option>
              {templates.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
          Nome interno
          <input value={name} onChange={(event) => setName(event.target.value)} required className={fieldClass} />
        </label>
        <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
          Assunto
          <input value={subject} onChange={(event) => setSubject(event.target.value)} required className={fieldClass} />
        </label>
        <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
          Pré-cabeçalho
          <input value={preheader} onChange={(event) => setPreheader(event.target.value)} className={fieldClass} />
        </label>
        <CampaignBodyEditor value={body} onChange={setBody} />
        <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
          Link de destino
          <input
            value={destinationUrl}
            onChange={(event) => setDestinationUrl(event.target.value)}
            placeholder="https://ajoiabrasil.com.br/artigo/..."
            className={fieldClass}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Nome de quem envia
            <input value={fromName} onChange={(event) => setFromName(event.target.value)} placeholder="Ajoia Brasil" className={fieldClass} />
          </label>
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Responder para
            <input value={replyTo} onChange={(event) => setReplyTo(event.target.value)} placeholder="contato@ajoiabrasil.com.br" className={fieldClass} />
          </label>
        </div>
        <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
          Segundo assunto, para teste
          <input value={abSubject} onChange={(event) => setAbSubject(event.target.value)} className={fieldClass} />
        </label>
        {abSubject.trim() && (
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Amostra do teste
            <input
              type="number"
              min={2}
              value={abSampleSize || ""}
              onChange={(event) => setAbSampleSize(Number(event.target.value) || 0)}
              className={fieldClass}
            />
          </label>
        )}
        <fieldset className="space-y-3 border border-white/10 p-4">
          <legend className="px-2 text-[11px] uppercase tracking-[0.16em] text-mist-dim">Público</legend>
          <label className="flex items-start gap-3 text-sm text-white">
            <input
              type="radio"
              checked={audienceMode === "LISTA"}
              onChange={() => {
                setAudienceMode("LISTA");
                setLegalBasis("CONSENT");
              }}
            />
            <span>
              Newsletter confirmada
              {audience
                ? ` · ${audience.reachable} podem receber${audience.suppressed ? `, ${audience.suppressed} bloqueados` : ""}`
                : ""}
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm text-white">
            <input type="radio" checked={audienceMode === "CSV"} onChange={() => setAudienceMode("CSV")} />
            <span>Arquivo CSV, incluído depois de criar a campanha</span>
          </label>
          {audienceMode === "CSV" && (
            <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
              Base do envio
              <select
                value={legalBasis}
                onChange={(event) => setLegalBasis(event.target.value as "CONSENT" | "LEGITIMATE_INTEREST")}
                className={fieldClass}
              >
                <option value="CONSENT">Consentimento</option>
                <option value="LEGITIMATE_INTEREST">Interesse legítimo</option>
              </select>
            </label>
          )}
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Origem da lista
            <input value={listSource} onChange={(event) => setListSource(event.target.value)} className={fieldClass} />
          </label>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Lote
            <input type="number" min={1} max={80} value={batchSize} onChange={(event) => setBatchSize(Number(event.target.value) || 40)} className={fieldClass} />
          </label>
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Teto do dia
            <input type="number" min={1} max={5000} value={dailyCap} onChange={(event) => setDailyCap(Number(event.target.value) || 400)} className={fieldClass} />
          </label>
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Janela, início
            <input type="number" min={0} max={23} value={windowStart} onChange={(event) => setWindowStart(Number(event.target.value) || 0)} className={fieldClass} />
          </label>
          <label className="block text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Janela, fim
            <input type="number" min={1} max={24} value={windowEnd} onChange={(event) => setWindowEnd(Number(event.target.value) || 19)} className={fieldClass} />
          </label>
        </div>
        <p className="text-xs leading-relaxed text-mist-dim">
          Um lote de {batchSize} leva cerca de {minutes} min, com pausa entre os envios. Se mais de 30% falharem, a campanha para sozinha. O horário é o de Brasília.
        </p>
        <label className="flex items-start gap-3 text-sm text-white">
          <input type="checkbox" checked={autoContinue} onChange={(event) => setAutoContinue(event.target.checked)} />
          <span>Seguir para o próximo lote sozinha, dentro da janela e do teto do dia.</span>
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block min-w-48 flex-1 text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            E-mail do teste
            <input value={testEmail} onChange={(event) => setTestEmail(event.target.value)} className={fieldClass} />
          </label>
          <button type="button" onClick={() => void sendTest()} disabled={testing} className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white hover:border-[#e8c56b] disabled:opacity-50">
            {testing ? "Enviando teste…" : "Enviar teste"}
          </button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block min-w-48 flex-1 text-[11px] uppercase tracking-[0.16em] text-mist-dim">
            Guardar como modelo
            <input value={templateName} onChange={(event) => setTemplateName(event.target.value)} className={fieldClass} />
          </label>
          <button type="button" onClick={() => void saveTemplate()} className="border border-white/20 px-4 py-3 text-xs uppercase tracking-[0.14em] text-white hover:border-[#e8c56b]">
            Guardar modelo
          </button>
        </div>
        {error && <p className="text-sm text-red-300">{error}</p>}
        {notice && <p className="text-sm text-emerald-300">{notice}</p>}
        <button type="submit" disabled={saving} className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50">
          {saving ? "Criando…" : "Criar campanha"}
        </button>
        <p className="text-xs text-mist-dim">
          Modelo de arquivo: {CAMPAIGN_CSV_SAMPLE.split("\n")[0]}. A análise do CSV acontece na campanha, antes de incluir alguém.
        </p>
      </div>
      <CampaignEmailPreview
        subject={subject}
        body={body}
        preheader={preheader}
        destinationUrl={destinationUrl}
        fromName={fromName}
      />
    </form>
  );
}
