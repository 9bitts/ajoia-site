export type EditionLink = {
  kicker: string;
  headline: string;
  articleUrl: string;
};

export type EditionDraft = {
  subject: string;
  previewText: string;
  kicker: string;
  headline: string;
  lead: string;
  note: string;
  author: string;
  dateLabel: string;
  imageUrl: string;
  imageAlt: string;
  articleUrl: string;
  also: EditionLink[];
};

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function paragraph(value: string) {
  const text = value.trim();
  if (!text) return "";
  return text
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.55;color:#1c1c1c;">${esc(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function alsoBlock(links: EditionLink[]) {
  if (links.length === 0) return "";
  const items = links
    .map(
      (link) => `<p style="margin:0 0 16px;">
${link.kicker.trim() ? `<span style="display:block;margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#8a6a22;">${esc(link.kicker)}</span>` : ""}
<a href="${esc(link.articleUrl)}" style="font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.3;color:#111113;text-decoration:underline;">${esc(link.headline)}</a>
</p>`
    )
    .join("");
  return `<div style="margin-top:32px;padding-top:22px;border-top:1px solid #e6e0d4;">
<p style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#6b6b6b;">Também nesta edição</p>
${items}
</div>`;
}

export function editionHtml(draft: EditionDraft, mode: "preview" | "send" | "test") {
  const unsub = mode === "send" ? "{{{RESEND_UNSUBSCRIBE_URL}}}" : "#sair";
  const testBanner =
    mode === "test"
      ? `<tr><td style="background:#e8c56b;padding:10px 24px;"><p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#111113;">Teste da redação · não foi para a lista</p></td></tr>`
      : "";
  const image = draft.imageUrl
    ? `<img src="${esc(draft.imageUrl)}" alt="${esc(draft.imageAlt || draft.headline)}" width="552" style="display:block;width:100%;max-width:552px;height:auto;border:0;margin:0 0 22px;">`
    : "";
  const byline = [draft.author, draft.dateLabel].filter(Boolean).join(" · ");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(draft.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f3efe6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3efe6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;">
<tr><td style="background:#111113;padding:28px 24px 22px;">
<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#e8c56b;">Newsletter</p>
<p style="margin:8px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.1;color:#ffffff;">Ajoia Brasil</p>
</td></tr>
${testBanner}
<tr><td style="padding:28px 24px 8px;">
${paragraph(draft.note)}
${image}
${draft.kicker.trim() ? `<p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#8a6a22;">${esc(draft.kicker)}</p>` : ""}
<h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:1.15;font-weight:normal;color:#111113;">${esc(draft.headline)}</h1>
${draft.lead.trim() ? `<p style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.5;color:#3a3a3a;">${esc(draft.lead).replace(/\n/g, "<br>")}</p>` : ""}
${byline ? `<p style="margin:0 0 22px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#6b6b6b;">${esc(byline)}</p>` : ""}
<a href="${esc(draft.articleUrl)}" style="display:inline-block;background:#111113;color:#e8c56b;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:0.14em;text-transform:uppercase;text-decoration:none;padding:14px 18px;">Ler a matéria</a>
${alsoBlock(draft.also)}
</td></tr>
<tr><td style="padding:28px 24px 32px;">
<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#6b6b6b;">Ajoia Brasil · Belo Horizonte</p>
${mode === "test" ? "" : `<p style="margin:8px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;"><a href="${unsub}" style="color:#111113;">Sair da lista</a></p>`}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function editionText(draft: EditionDraft, mode: "preview" | "send" | "test") {
  const unsub = mode === "send" ? "{{{RESEND_UNSUBSCRIBE_URL}}}" : "";
  const extras = draft.also.flatMap((link) => [link.kicker, link.headline, link.articleUrl]);
  return [
    mode === "test" ? "Teste da redação. Este e-mail não foi para a lista." : "",
    draft.note.trim(),
    draft.kicker,
    draft.headline,
    draft.lead.trim(),
    [draft.author, draft.dateLabel].filter(Boolean).join(" · "),
    draft.articleUrl,
    extras.length ? "Também nesta edição" : "",
    ...extras,
    "",
    "Ajoia Brasil · Belo Horizonte",
    mode === "test" ? "" : unsub ? `Sair da lista: ${unsub}` : "Sair da lista",
  ]
    .filter((line) => line !== "")
    .join("\n\n");
}
