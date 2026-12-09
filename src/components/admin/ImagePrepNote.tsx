const SQUOOSH = "https://squoosh.app/";

const SPEC = {
  cover:
    "A capa sai em 16:10, com até 1600 × 1000 pixels, já comprimida. A foto escolhida pode ter até 20 MB.",
  inline:
    "A foto do meio precisa ter até 1600 pixels de largura e no máximo 20 MB.",
} as const;

export function ImagePrepNote({ kind }: { kind: keyof typeof SPEC }) {
  return (
    <div className="space-y-1">
      {kind === "cover" ? (
        <p className="text-sm text-mist-muted">
          Inserir foto e Ajustar foto abrem o enquadramento. Você escolhe o recorte e o site grava a capa no tamanho da página e da busca.
        </p>
      ) : (
        <p className="text-sm text-mist-muted">
          Se precisar adequar a imagem, use este link:{" "}
          <a
            href={SQUOOSH}
            target="_blank"
            rel="noreferrer"
            className="text-white underline decoration-white/40 underline-offset-2 hover:text-gold"
          >
            {SQUOOSH}
          </a>
        </p>
      )}
      <p className="text-sm font-medium text-red-400">{SPEC[kind]}</p>
    </div>
  );
}
