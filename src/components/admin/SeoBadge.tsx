import { seoToneLabel, type SeoTone } from "@/lib/seo-score";

export function SeoBadge({ score, tone }: { score: number; tone: SeoTone }) {
  return (
    <span
      className="desk-badge desk-seo-badge"
      data-tone={tone}
      title={tone === "off" ? seoToneLabel.off : `Preparo ${seoToneLabel[tone].toLowerCase()}: ${score} de 100`}
    >
      {tone === "off" ? seoToneLabel.off : `${score}/100`}
    </span>
  );
}
