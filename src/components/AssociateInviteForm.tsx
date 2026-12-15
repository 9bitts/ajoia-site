"use client";

import { FormEvent, useState } from "react";
import { TurnstileField } from "@/components/TurnstileField";
import { maritalStatuses } from "@/lib/associate";

const fieldClass =
  "mt-2 w-full border border-white/15 bg-black/40 px-4 py-3 text-base text-white outline-none focus:border-mist/50";

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">{label}</span>
      {children}
      {hint ? <span className="mt-2 block text-xs text-mist-dim">{hint}</span> : null}
    </label>
  );
}

export function AssociateInviteForm({ token }: { token: string }) {
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [loading, setLoading] = useState(false);
  const [bioCount, setBioCount] = useState(0);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = event.currentTarget;
    const res = await fetch(`/api/convite/${token}`, { method: "POST", body: new FormData(form) });
    const json = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(json.error || "Não foi possível enviar o cadastro.");
      return;
    }
    setOk(json.message);
  }

  if (ok) {
    return (
      <div className="border border-white/10 bg-ink-elevated/40 p-6 md:p-8">
        <p className="text-sm leading-relaxed text-emerald-300">{ok}</p>
      </div>
    );
  }

  return (
    <form className="border border-white/10 bg-ink-elevated/40 p-6 md:p-8" onSubmit={onSubmit}>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Nome completo">
          <input name="fullName" required minLength={5} autoComplete="name" className={fieldClass} />
        </Field>
        <Field label="Nome profissional">
          <input name="professionalName" required minLength={2} className={fieldClass} />
        </Field>
        <Field label="CPF">
          <input name="cpf" required inputMode="numeric" autoComplete="off" className={fieldClass} />
        </Field>
        <Field label="Nacionalidade">
          <input name="nationality" required minLength={2} className={fieldClass} />
        </Field>
        <Field label="Naturalidade">
          <input name="birthplace" required minLength={2} className={fieldClass} />
        </Field>
        <Field label="Estado civil">
          <select name="maritalStatus" required defaultValue="" className={fieldClass}>
            <option value="" disabled>
              Escolha
            </option>
            {maritalStatuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Data de nascimento">
          <input name="birthDate" type="date" required className={fieldClass} />
        </Field>
        <Field label="Profissão">
          <input name="profession" required minLength={2} className={fieldClass} />
        </Field>
        <Field label="Registro profissional" hint="Quando houver.">
          <input name="professionalRegistry" className={fieldClass} />
        </Field>
        <Field label="Entidade do registro" hint="Quando houver.">
          <input name="registryEntity" className={fieldClass} />
        </Field>
        <div className="md:col-span-2">
          <Field label="Endereço completo de residência">
            <textarea name="address" required minLength={8} rows={3} className={fieldClass} />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Filiação">
            <input name="parentage" required minLength={5} className={fieldClass} />
          </Field>
        </div>
        <Field label="E-mail">
          <input name="email" type="email" required autoComplete="email" className={fieldClass} />
        </Field>
        <div className="md:col-span-2">
          <Field label="Minibio" hint={`${bioCount}/250 caracteres`}>
            <textarea
              name="bio"
              required
              minLength={10}
              maxLength={250}
              rows={4}
              className={fieldClass}
              onChange={(event) => setBioCount(event.target.value.length)}
            />
          </Field>
        </div>
        <Field label="Foto 3x4 da carteira" hint="JPG, PNG ou WebP, até 20 MB.">
          <input
            name="photoCard"
            type="file"
            required
            accept="image/jpeg,image/png,image/webp"
            className={`${fieldClass} file:mr-3 file:border-0 file:bg-transparent file:text-sm file:text-mist`}
          />
        </Field>
        <Field label="Foto para a página de colunista" hint="Fica só na ficha interna. JPG, PNG ou WebP, até 20 MB.">
          <input
            name="photoColumn"
            type="file"
            required
            accept="image/jpeg,image/png,image/webp"
            className={`${fieldClass} file:mr-3 file:border-0 file:bg-transparent file:text-sm file:text-mist`}
          />
        </Field>
        <Field label="Documento com foto e CPF" hint="JPG, PNG, WebP ou PDF, até 12 MB.">
          <input
            name="identityDocument"
            type="file"
            required
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className={`${fieldClass} file:mr-3 file:border-0 file:bg-transparent file:text-sm file:text-mist`}
          />
        </Field>
        <Field label="Registro profissional" hint="Cópia, quando houver. JPG, PNG, WebP ou PDF, até 12 MB.">
          <input
            name="registryDocument"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className={`${fieldClass} file:mr-3 file:border-0 file:bg-transparent file:text-sm file:text-mist`}
          />
        </Field>
        <div className="md:col-span-2">
          <Field label="Veículos de comunicação e mídias próprias" hint="Se não houver, escreva isso.">
            <textarea name="outlets" required minLength={2} rows={3} className={fieldClass} />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Perfil nas redes sociais" hint="Se não houver, escreva isso.">
            <textarea name="socialProfiles" required minLength={2} rows={3} className={fieldClass} />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Veículos em que atua" hint="Opcional.">
            <textarea name="activeOutlets" rows={3} className={fieldClass} />
          </Field>
        </div>
      </div>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="mt-5">
        <TurnstileField />
      </div>
      <p className="mt-5 text-xs leading-relaxed text-mist-dim">
        CPF, filiação, endereço, fotos e documentos ficam na ficha interna da associação. Este
        envio não publica perfil nem cria conta de colunista.
      </p>
      {error ? <p className="mt-4 text-sm text-red-300">{error}</p> : null}
      <button
        type="submit"
        disabled={loading}
        className="btn-primary mt-6 w-full text-xs uppercase tracking-[0.14em] disabled:opacity-50"
      >
        {loading ? "Enviando…" : "Enviar cadastro"}
      </button>
    </form>
  );
}
