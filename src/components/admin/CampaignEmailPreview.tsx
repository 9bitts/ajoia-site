"use client";

import { campaignComposeWarnings, campaignFromLine, renderCampaignEmail } from "@/lib/campaign-mail";

export function CampaignEmailPreview({
  subject,
  body,
  preheader,
  destinationUrl,
  fromName,
}: {
  subject: string;
  body: string;
  preheader: string;
  destinationUrl: string;
  fromName: string;
}) {
  const rendered = renderCampaignEmail({
    subject: subject.trim() || "Assunto",
    bodyHtml: body,
    preheader,
    name: "Ana Souza",
    email: "ana@example.com",
    destinationUrl,
    fromName,
    preview: true,
  });
  const warnings = campaignComposeWarnings(subject, body);
  const from = campaignFromLine(fromName);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Prévia</p>
      <dl className="mt-3 space-y-2 text-sm">
        <div>
          <dt className="text-[11px] uppercase tracking-[0.14em] text-mist-dim">De</dt>
          <dd className="text-white">{from}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-[0.14em] text-mist-dim">Assunto</dt>
          <dd className="text-white">{subject.trim() ? rendered.subject : "—"}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-[0.14em] text-mist-dim">Pré-cabeçalho</dt>
          <dd className="text-mist-muted">{preheader.trim() || "—"}</dd>
        </div>
      </dl>
      {warnings.subjectLong && (
        <p className="mt-3 text-sm text-amber-200">O assunto passou de 60 caracteres. Caixas de entrada costumam cortar.</p>
      )}
      {warnings.missingLink && (
        <p className="mt-3 text-sm text-amber-200">O texto não tem {"{{link}}"}. O botão de destino não aparece.</p>
      )}
      <iframe
        title="Prévia da campanha"
        sandbox=""
        srcDoc={rendered.html}
        className="mt-4 h-[720px] w-full border border-white/10 bg-[#f3efe6]"
      />
    </div>
  );
}
