"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { associateCategories } from "@/lib/associate";
import type { CardGap } from "@/lib/associate-card";

const fieldClass =
  "mt-1 w-full border border-[var(--line-strong)] bg-[var(--field)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-gold/60";

const labels: Record<string, string> = {
  registrationNumber: "Nº do registro",
  professionalName: "Nome de jornalista",
  fullName: "Nome completo",
  profession: "Profissão",
  professionalRegistry: "Registro profissional (DRT)",
  registryEntity: "Entidade do registro",
  cpf: "CPF",
  birthDate: "Data de nascimento",
  nationality: "Nacionalidade",
  parentage: "Filiação",
};

export function AssociateCardActions({
  id,
  gaps,
  ready,
}: {
  id: string;
  gaps: CardGap[];
  ready: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const res = await fetch(`/api/admin/associados/${id}/carteira`, { method: "POST", body: form });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(json.error || "Não foi possível guardar.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="sm:col-span-2 space-y-4">
      {gaps.length ? (
        <div>
          <p className="text-sm font-medium text-[#b42318]">Falta para a carteirinha:</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-[#b42318]">
            {gaps.map((gap) => (
              <li key={gap.key}>{gap.label}</li>
            ))}
          </ul>
          <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
            {gaps
              .filter((gap) => gap.key !== "photoCard" && gap.key !== "category")
              .map((gap) => (
                <label key={gap.key} className="block text-sm text-[#b42318]">
                  {labels[gap.key] || gap.label}
                  <input
                    name={gap.key}
                    type={gap.key === "birthDate" ? "date" : "text"}
                    className={fieldClass}
                  />
                </label>
              ))}
            {gaps.some((gap) => gap.key === "photoCard") ? (
              <label className="block text-sm text-[#b42318] sm:col-span-2">
                Foto 3x4
                <input name="photoCard" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block text-sm" />
              </label>
            ) : null}
            {gaps.some((gap) => gap.key === "category") ? (
              <label className="block text-sm text-[#b42318]">
                Categoria de associado
                <select name="category" className={fieldClass} defaultValue="">
                  <option value="">Escolha</option>
                  {associateCategories.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {error ? <p className="text-sm text-[#b42318] sm:col-span-2">{error}</p> : null}
            <button
              type="submit"
              disabled={saving}
              className="border border-[var(--line-strong)] px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-[var(--text)] sm:col-span-2"
            >
              {saving ? "Guardando" : "Guardar o que falta"}
            </button>
          </form>
        </div>
      ) : null}

      {ready ? (
        <div>
          <div className="grid gap-3 sm:grid-cols-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/admin/associados/${id}/carteirinha?lado=frente`}
              alt="Frente da carteirinha"
              className="w-full border border-[var(--line)]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/admin/associados/${id}/carteirinha?lado=verso`}
              alt="Verso da carteirinha"
              className="w-full border border-[var(--line)]"
            />
          </div>
          <a
            href={`/api/admin/associados/${id}/carteirinha`}
            className="mt-3 inline-block border border-[var(--line-strong)] px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-[var(--text)]"
          >
            Baixar carteirinha para a gráfica
          </a>
          <p className="mt-2 text-sm text-mist-muted">
            O arquivo sai em PDF, frente e verso, com as marcas de corte para imprimir em 85,6 × 54 mm.
          </p>
        </div>
      ) : (
        <p className="text-sm text-[#b42318]">A carteirinha só pode ser baixada quando esses dados estiverem completos.</p>
      )}
    </div>
  );
}
