export const newsletterWelcome = {
  title: "Bem-vindo à família Ajoia",
  paragraphs: [
    "Sua inscrição está confirmada.",
    "Agora você faz parte de quem acompanha o Brasil de perto. Política, cidade, opinião e o essencial de cada dia chegam sem ruído, com rigor e com o compromisso de contar o que importa.",
    "As melhores notícias do país, escolhidas por uma redação independente. Que bom ter você com a gente.",
  ],
};

const newsletterInvite = {
  title: "Confirme sua inscrição",
  paragraphs: [
    "Falta um passo para entrar na newsletter da Ajoia Brasil.",
    "Ao confirmar, você passa a receber uma edição quando a redação tem o que publicar: a matéria do momento e mais algumas leituras.",
    "Se você não pediu esta inscrição, ignore este e-mail.",
  ],
};

function esc(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function newsletterInviteText(confirmUrl: string) {
  return [...newsletterInvite.paragraphs, confirmUrl].join("\n\n");
}

export function newsletterInviteHtml(confirmUrl: string) {
  const paragraphs = newsletterInvite.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.55;color:#3a3a3a;">${paragraph}</p>`
    )
    .join("");
  return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:0;background:#f3efe6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3efe6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;">
<tr><td style="background:#111113;padding:28px 24px;">
<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#e8c56b;">Newsletter</p>
<h1 style="margin:10px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:32px;line-height:1.15;font-weight:normal;color:#ffffff;">${newsletterInvite.title}</h1>
</td></tr>
<tr><td style="padding:28px 24px 32px;">
${paragraphs}
<p style="margin:24px 0 0;"><a href="${esc(confirmUrl)}" style="display:inline-block;background:#111113;color:#e8c56b;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:0.14em;text-transform:uppercase;text-decoration:none;padding:14px 18px;">Confirmar inscrição</a></p>
<p style="margin:28px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#6b6b6b;">Ajoia Brasil · Belo Horizonte</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
