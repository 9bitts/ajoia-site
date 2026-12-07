import type { BookBinding, StoreItemKind, StoreItemStatus, StoreOrderStatus } from "@prisma/client";

export function formatCents(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function centsToInput(cents: number) {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export const kindLabel: Record<StoreItemKind, string> = {
  LIVRO: "Livro",
  REVISTA: "Revista",
  DOCUMENTARIO: "Documentário",
  OUTRO: "Outro item",
};

export const formatLabel = {
  IMPRESSO: "Impresso",
  DIGITAL: "Digital",
  AMBOS: "Impresso e digital",
} as const;

export const freightLabel = {
  PAC: "PAC",
  SEDEX: "SEDEX",
} as const;

export const shipmentStatusLabel = {
  PREPARANDO: "Preparando",
  ENVIADO: "Enviado",
  ENTREGUE: "Entregue",
} as const;

export const statusLabel: Record<StoreItemStatus, string> = {
  DRAFT: "Rascunho",
  PUBLISHED: "Publicado",
};

export const bindingLabel: Record<BookBinding, string> = {
  BROCHURA: "Brochura",
  DURA: "Capa dura",
  POCKET: "Pocket",
};

export const orderStatusLabel: Record<StoreOrderStatus, string> = {
  AGUARDANDO_PAGAMENTO: "Aguardando pagamento",
  PAGO: "Pago",
  ENVIADO: "Enviado",
  ENTREGUE: "Entregue",
  CANCELADO: "Cancelado",
};

export function stockLabel(stock: number) {
  return stock > 0 ? "Disponível" : "Esgotado";
}
