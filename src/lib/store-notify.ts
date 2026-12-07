import { siteConfig } from "@/data/site";
import { sendPortalMail } from "@/lib/mail";
import { prisma } from "@/lib/db";
import { absoluteUrl } from "@/lib/site-url";
import { formatCents } from "@/lib/store-format";

export async function notifyPaidOrder(orderId: string) {
  const order = await prisma.storeOrder.findUnique({
    where: { id: orderId },
    include: { lines: true, shipments: true },
  });
  if (!order || !order.paidAt) return;

  const lines = order.lines
    .map((line) => `${line.quantity}× ${line.name} (${line.format === "DIGITAL" ? "digital" : "impresso"}) — ${formatCents(line.unitCents * line.quantity)}`)
    .join("\n");
  const page = absoluteUrl(`/livraria/pedido/${order.code}`);
  const receipt = absoluteUrl(`/livraria/pedido/${order.code}/recibo`);

  await sendPortalMail({
    to: order.buyerEmail,
    subject: `Pedido ${order.code} pago — Livraria Ajoia`,
    text: [
      `Olá, ${order.buyerName}.`,
      "",
      `O pagamento do pedido ${order.code} foi confirmado.`,
      lines,
      order.freightCents ? `Frete: ${formatCents(order.freightCents)}` : "Sem frete (só arquivo digital).",
      `Total: ${formatCents(order.totalCents)}`,
      "",
      `Acompanhe em ${page}`,
      `Recibo: ${receipt}`,
      "",
      siteConfig.name,
    ].join("\n"),
  });

  const authors = new Map<string, { email: string; name: string }>();
  for (const shipment of order.shipments) {
    if (!shipment.authorEmail) continue;
    authors.set(shipment.authorEmail, { email: shipment.authorEmail, name: shipment.authorName });
  }
  for (const line of order.lines) {
    if (line.format !== "DIGITAL" || !line.authorId) continue;
    const author = await prisma.storeAuthor.findUnique({
      where: { id: line.authorId },
      select: { email: true, name: true },
    });
    if (author?.email) authors.set(author.email, { email: author.email, name: author.name });
  }

  for (const author of authors.values()) {
    const ownLines = order.lines.filter((line) => line.authorName === author.name);
    const share = ownLines.reduce((sum, line) => sum + line.authorShareCents, 0);
    await sendPortalMail({
      to: author.email,
      subject: `Venda paga ${order.code} — envio da livraria`,
      text: [
        `Olá, ${author.name}.`,
        "",
        `O pedido ${order.code} foi pago. O valor entrou na conta Mercado Pago da Ajoia Brasil.`,
        `A sua parte, 60% da obra, é ${formatCents(share)}. A Ajoia retém 40% da obra e o frete, para os Correios.`,
        "",
        ownLines
          .map((line) => `${line.quantity}× ${line.name} (${line.format === "DIGITAL" ? "digital" : "impresso"})`)
          .join("\n"),
        "",
        `Entrega: ${order.buyerName}`,
        order.addressLine,
        `${order.addressZip} ${order.addressCity}/${order.addressState}`,
        order.buyerPhone ? `Telefone: ${order.buyerPhone}` : "",
        order.buyerEmail,
        "",
        "O impresso sai pelo associado. Quando postar, o gestor registra o código dos Correios no painel.",
        receipt,
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }

  await sendPortalMail({
    subject: `[Livraria] pedido pago ${order.code}`,
    text: `${order.buyerName} <${order.buyerEmail}> pagou ${formatCents(order.totalCents)}. Repasse aos autores: ${formatCents(order.authorShareCents)}. ${receipt}`,
  });
}
