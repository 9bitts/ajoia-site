export type PriceFields = {
  priceCents: number;
  digitalPriceCents?: number | null;
  promoPriceCents?: number | null;
  promoUntil?: Date | string | null;
  format?: "IMPRESSO" | "DIGITAL" | "AMBOS" | string;
};

export function promoActive(item: PriceFields, now = new Date()) {
  if (item.promoPriceCents == null) return false;
  if (!item.promoUntil) return true;
  const until = item.promoUntil instanceof Date ? item.promoUntil : new Date(item.promoUntil);
  return until.getTime() >= now.getTime();
}

export function physicalPrice(item: PriceFields, now = new Date()) {
  if (promoActive(item, now) && item.promoPriceCents != null) return item.promoPriceCents;
  return item.priceCents;
}

export function digitalPrice(item: PriceFields) {
  return item.digitalPriceCents ?? item.priceCents;
}

export function lineUnitPrice(item: PriceFields, format: "IMPRESSO" | "DIGITAL", now = new Date()) {
  return format === "DIGITAL" ? digitalPrice(item) : physicalPrice(item, now);
}

export function formatsOf(item: { format?: string | null }): Array<"IMPRESSO" | "DIGITAL"> {
  if (item.format === "DIGITAL") return ["DIGITAL"];
  if (item.format === "AMBOS") return ["IMPRESSO", "DIGITAL"];
  return ["IMPRESSO"];
}
