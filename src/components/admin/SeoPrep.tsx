import { seoToneLabel, type SeoScore } from "@/lib/seo-score";

export function SeoPrep({ result }: { result: SeoScore }) {
  const checks = [...result.checks].sort((a, b) => {
    if (a.id === "index") return -1;
    if (b.id === "index") return 1;
    return b.max - b.points - (a.max - a.points);
  });

  return (
    <section id="preparo" className="desk-seo" aria-labelledby="preparo-titulo">
      <div className="desk-seo-head">
        <h2 id="preparo-titulo" className="kicker">
          Preparo para o Google
        </h2>
        <p className="desk-seo-score" data-tone={result.tone} aria-live="polite">
          {result.tone !== "off" && (
            <>
              <strong>{result.score}</strong>
              <span>/100</span>
            </>
          )}
          <span className="desk-badge desk-seo-badge" data-tone={result.tone}>
            {seoToneLabel[result.tone]}
          </span>
        </p>
      </div>
      {result.tone !== "off" && (
        <div className="desk-seo-bar" data-tone={result.tone} aria-hidden="true">
          <span style={{ width: `${result.score}%` }} />
        </div>
      )}
      <ul className="desk-checks desk-seo-checks">
        {checks.map((item) => (
          <li key={item.id} data-state={item.state}>
            <span className="desk-seo-detail">{item.detail}</span>
            {item.max > 0 && (
              <span className="desk-seo-points">
                {item.points}/{item.max}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="desk-note">
        Nota interna sobre como a matéria está montada. Ela orienta a edição, não
        impede a publicação e não indica a posição no Google.
      </p>
    </section>
  );
}
