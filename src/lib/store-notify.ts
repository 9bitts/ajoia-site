import { siteConfig } from "@/data/site";
import { sendPortalMail } from "@/lib/mail";
import { prisma } from "@/lib/db";
import { absoluteUrl } from "@/lib/site-url";
import { formatCents } from "@/lib/store-format";
import { authorSettlement } from "@/lib/store-split";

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

  const settlements: string[] = [];
  for (const author of authors.values()) {
    const ownLines = order.lines.filter((line) => line.authorName === author.name);
    const goods = ownLines.reduce((sum, line) => sum + line.unitCents * line.quantity, 0);
    const keep = ownLines.reduce((sum, line) => sum + line.authorShareCents, 0);
    const freight = order.shipments
      .filter((shipment) => shipment.authorName === author.name)
      .reduce((sum, shipment) => sum + shipment.freightCents, 0);
    const settlement = authorSettlement({ goodsCents: goods, authorKeepCents: keep, freightCents: freight });
    settlements.push(
      `${author.name}: recebe ${formatCents(settlement.receivedCents)} e envia ${formatCents(settlement.dueCents)} à Ajoia.`,
    );
    await sendPortalMail({
      to: author.email,
      subject: `Venda paga ${order.code} — envio da livraria`,
      text: [
        `Olá, ${author.name}.`,
        "",
        `O pedido ${order.code} foi pago. ${formatCents(settlement.receivedCents)} entraram na sua conta Mercado Pago (suas obras e o frete).`,
        `Envie à Ajoia ${formatCents(settlement.dueCents)}: 40% da obra mais o frete dos Correios.`,
        `Permanece com você ${formatCents(settlement.keepCents)}, que são 60% da obra.`,
        "Emita o recibo de 100% (obra e frete). A Ajoia emite a nota só do valor que você enviar.",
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
        "O impresso sai por você. Quando postar, o gestor registra o código dos Correios no painel.",
        receipt,
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }

  const due = order.ajoiaShareCents + order.tiShareCents + order.mktShareCents + order.freightCents;
  await sendPortalMail({
    subject: `[Livraria] pedido pago ${order.code}`,
    text: [
      `${order.buyerName} <${order.buyerEmail}> pagou ${formatCents(order.totalCents)}.`,
      `O valor caiu na conta Mercado Pago de cada associado. Peça a devolução de ${formatCents(due)} (40% da obra mais o frete).`,
      ...settlements,
      receipt,
    ].join("\n"),
  });
}
