import { formatImageBytes, type ImageFacts } from "@/lib/image-facts";

export function ImageFactsNote({ facts }: { facts: ImageFacts | null }) {
  if (!facts || (!facts.width && !facts.bytes && !facts.caption && !facts.credit)) return null;
  const size = formatImageBytes(facts.bytes);
  const measure = facts.width && facts.height ? `${facts.width} × ${facts.height} px` : "";
  const technical = [measure, size].filter(Boolean).join(" · ");
  return (
    <p className="image-facts text-sm font-medium">
      Dados da imagem{technical ? `: ${technical}` : "."}
      {facts.caption ? <span className="mt-1 block font-normal">Legenda: {facts.caption}</span> : null}
      {facts.credit ? <span className="mt-1 block font-normal">Crédito: {facts.credit}</span> : null}
    </p>
  );
}
