const SQUOOSH = "https://squoosh.app/";

const SPEC = {
  cover:
    "A foto de capa precisa ser horizontal, na proporção 16:10, com 1600 × 1000 pixels, e ter no máximo 20 MB.",
  inline:
    "A foto do meio precisa ter até 1600 pixels de largura e no máximo 20 MB.",
} as const;

export function ImagePrepNote({ kind }: { kind: keyof typeof SPEC }) {
  return (
    <div className="space-y-1">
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
      <p className="text-sm font-medium text-red-400">{SPEC[kind]}</p>
    </div>
  );
}
