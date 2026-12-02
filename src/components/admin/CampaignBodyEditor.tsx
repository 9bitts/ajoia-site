"use client";

import { useRef } from "react";
import { applyCampaignLinePrefix } from "@/lib/campaign-mail";

const fieldClass =
  "mt-2 w-full border border-white/15 bg-black/30 px-3 py-2 text-sm leading-relaxed text-white outline-none focus:border-[#e8c56b]";

export function CampaignBodyEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  function mark(prefix: "# " | "## ") {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = applyCampaignLinePrefix(value, start, end, prefix);
    onChange(next.value);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(next.cursor, next.cursor);
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Texto</span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => mark("# ")}
            className="border border-white/15 px-2 py-1 font-serif text-sm text-white hover:border-[#e8c56b]"
          >
            Título
          </button>
          <button
            type="button"
            onClick={() => mark("## ")}
            className="border border-white/15 px-2 py-1 font-serif text-sm italic text-[#e8c56b] hover:border-[#e8c56b]"
          >
            Intertítulo
          </button>
        </div>
      </div>
      <textarea
        ref={ref}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={14}
        className={`${fieldClass} font-serif`}
      />
      <p className="mt-2 text-xs leading-relaxed text-mist-dim">
        Uma linha em branco separa parágrafos. {"{{nome}}"} vira o nome da pessoa, ou a parte de antes do @.
        {" {{link}}"} vira o botão do destino. O HTML colado vira texto.
      </p>
    </div>
  );
}
