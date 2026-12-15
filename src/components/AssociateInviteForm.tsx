"use client";

import { FormEvent, useState } from "react";
import { TurnstileField } from "@/components/TurnstileField";
import { maritalStatuses } from "@/lib/associate";

const control = "associate-control";

function Field({
  label,
  children,
  hint,
  wide,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  wide?: boolean;
}) {
  return (
    <label className={wide ? "associate-label associate-span" : "associate-label"}>
      <span className="associate-label-name">{label}</span>
      {children}
      {hint ? <span className="associate-hint">{hint}</span> : null}
    </label>
  );
}

function FilePick({
  name,
  accept,
  required,
}: {
  name: string;
  accept: string;
  required?: boolean;
}) {
  const [fileName, setFileName] = useState("");

  return (
    <span className="associate-file">
      <input
        name={name}
        type="file"
        required={required}
        accept={accept}
        className="associate-file-input"
        onChange={(event) => setFileName(event.target.files?.[0]?.name || "")}
      />
      <span className="associate-file-button">Escolher arquivo</span>
      <span className="associate-file-name">{fileName || "Nenhum arquivo"}</span>
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="associate-section">
      <h2>{title}</h2>
      <div className="associate-grid">{children}</div>
    </section>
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
      <div className="associate-form">
        <p className="associate-ok">{ok}</p>
      </div>
    );
  }

  return (
    <form className="associate-form" onSubmit={onSubmit}>
      <Section title="Identificação">
        <Field label="Nome completo">
          <input name="fullName" required minLength={5} autoComplete="name" placeholder="Nome civil" className={control} />
        </Field>
        <Field label="Nome profissional">
          <input name="professionalName" required minLength={2} placeholder="Nome na associação" className={control} />
        </Field>
        <Field label="CPF">
          <input name="cpf" required inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" className={control} />
        </Field>
        <Field label="Nacionalidade">
          <input name="nationality" required minLength={2} placeholder="Brasileira" className={control} />
        </Field>
        <Field label="Naturalidade">
          <input name="birthplace" required minLength={2} placeholder="Cidade e estado" className={control} />
        </Field>
        <Field label="Estado civil">
          <select name="maritalStatus" required defaultValue="" className={control}>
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
          <input name="birthDate" type="date" required className={control} />
        </Field>
        <Field label="Profissão">
          <input name="profession" required minLength={2} className={control} />
        </Field>
        <Field label="Registro profissional" hint="Quando houver.">
          <input name="professionalRegistry" className={control} />
        </Field>
        <Field label="Entidade do registro">
          <input name="registryEntity" required minLength={2} className={control} />
        </Field>
        <Field label="Endereço completo de residência" wide>
          <textarea name="address" required minLength={8} rows={3} className={control} />
        </Field>
        <Field label="Filiação" wide>
          <input name="parentage" required minLength={5} placeholder="Nome da mãe e do pai" className={control} />
        </Field>
        <Field label="E-mail">
          <input name="email" type="email" required autoComplete="email" placeholder="nome@email.com" className={control} />
        </Field>
      </Section>

      <Section title="Apresentação">
        <Field label="Minibio" hint={`${bioCount}/250 caracteres, contando os espaços`} wide>
          <textarea
            name="bio"
            required
            minLength={10}
            maxLength={250}
            rows={4}
            placeholder="Um parágrafo curto sobre a sua trajetória."
            className={control}
            onChange={(event) => setBioCount(event.target.value.length)}
          />
        </Field>
      </Section>

      <Section title="Fotos e documentos">
        <Field label="Foto 3x4 da carteira" hint="JPG, PNG ou WebP, até 20 MB.">
          <FilePick name="photoCard" required accept="image/jpeg,image/png,image/webp" />
        </Field>
        <Field label="Foto para a página de colunista" hint="Fica só na ficha interna. JPG, PNG ou WebP, até 20 MB.">
          <FilePick name="photoColumn" required accept="image/jpeg,image/png,image/webp" />
        </Field>
        <Field label="Documento com foto e CPF" hint="JPG, PNG, WebP ou PDF, até 12 MB.">
          <FilePick name="identityDocument" required accept="image/jpeg,image/png,image/webp,application/pdf" />
        </Field>
        <Field label="Registro profissional" hint="Cópia, quando houver. JPG, PNG, WebP ou PDF, até 12 MB.">
          <FilePick name="registryDocument" accept="image/jpeg,image/png,image/webp,application/pdf" />
        </Field>
      </Section>

      <Section title="Atuação">
        <Field label="Veículos de comunicação e mídias próprias" hint="Se não houver, escreva isso." wide>
          <textarea name="outlets" required minLength={2} rows={3} className={control} />
        </Field>
        <Field label="Perfil nas redes sociais" hint="Se não houver, escreva isso." wide>
          <textarea name="socialProfiles" required minLength={2} rows={3} className={control} />
        </Field>
        <Field label="Veículos em que atua" hint="Opcional." wide>
          <textarea name="activeOutlets" rows={3} className={control} />
        </Field>
      </Section>

      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="mt-5">
        <TurnstileField />
      </div>
      <p className="associate-footnote">
        CPF, filiação, endereço, fotos e documentos ficam na ficha interna da associação. Este
        envio não publica perfil nem cria conta de colunista.
      </p>
      {error ? <p className="associate-error">{error}</p> : null}
      <button type="submit" disabled={loading} className="btn-primary associate-submit text-xs uppercase tracking-[0.14em] disabled:opacity-50">
        {loading ? "Enviando…" : "Enviar cadastro"}
      </button>
    </form>
  );
}
