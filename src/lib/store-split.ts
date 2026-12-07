/** Participação da minuta: 60% autor, 20% Ajoia, 15% TI, 5% marketing. O resto dos centavos fica no marketing. */
export function splitWorkCents(amountCents: number) {
  const amount = Math.max(0, Math.round(amountCents));
  const author = Math.floor((amount * 60) / 100);
  const ajoia = Math.floor((amount * 20) / 100);
  const ti = Math.floor((amount * 15) / 100);
  const mkt = amount - author - ajoia - ti;
  return { author, ajoia, ti, mkt };
}

export function addSplits(
  parts: Array<{ author: number; ajoia: number; ti: number; mkt: number }>,
) {
  return parts.reduce(
    (sum, part) => ({
      author: sum.author + part.author,
      ajoia: sum.ajoia + part.ajoia,
      ti: sum.ti + part.ti,
      mkt: sum.mkt + part.mkt,
    }),
    { author: 0, ajoia: 0, ti: 0, mkt: 0 },
  );
}
