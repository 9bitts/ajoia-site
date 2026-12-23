import type { ReactNode } from "react";
import { AssociateCardActions } from "@/components/admin/AssociateCardActions";
import { loadOpenAssociates, type OpenAssociate } from "@/lib/associate-open";

function value(text: string) {
  return text.trim() || "—";
}

function Photo({ src, alt }: { src: string; alt: string }) {
  if (!src) return <span className="text-mist-muted">Sem foto</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className="mt-1 h-28 w-24 object-cover" />
  );
}

function Field({ label, missing, children }: { label: string; missing?: boolean; children: ReactNode }) {
  return (
    <p className="text-sm leading-relaxed text-mist-muted">
      <span className={`text-[11px] uppercase tracking-[0.12em] ${missing ? "text-[#b42318]" : "text-mist-dim"}`}>{label}</span>
      <span className={`mt-0.5 block ${missing ? "text-[#b42318]" : "text-[var(--text)]"}`}>{children}</span>
    </p>
  );
}

function cardValue(text: string, missing: boolean) {
  if (missing) return "Falta";
  return value(text);
}

function Card({ person, children }: { person: OpenAssociate; children: ReactNode }) {
  return (
    <article className="border border-white/10 px-4 py-4">
      <h3 className="font-display text-xl text-[var(--text)]">
        {person.registrationNumber ? `${person.registrationNumber} · ` : ""}
        {person.journalistName}
        {person.deceased ? " · Falecido" : ""}
      </h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{children}</div>
    </article>
  );
}

export async function AssociateCardList() {
  const people = await loadOpenAssociates();
  return (
    <div className="space-y-4">
      {people.map((person) => {
        const missing = new Set(person.cardGaps.map((gap) => gap.key));
        return (
        <Card key={person.id} person={person}>
          <Field label="Nº do registro" missing={missing.has("registrationNumber")}>
            {cardValue(person.registrationNumber, missing.has("registrationNumber"))}
          </Field>
          <Field label="Nome de jornalista" missing={missing.has("professionalName")}>
            {cardValue(person.journalistName, missing.has("professionalName"))}
          </Field>
          <Field label="Categoria de associado" missing={missing.has("category")}>
            {cardValue(person.category, missing.has("category"))}
          </Field>
          <Field label="Profissão" missing={missing.has("profession")}>
            {cardValue(person.profession, missing.has("profession"))}
          </Field>
          <Field label="Registro profissional (DRT)" missing={missing.has("professionalRegistry")}>
            {cardValue(person.professionalRegistry, missing.has("professionalRegistry"))}
          </Field>
          <Field label="Entidade do registro" missing={missing.has("registryEntity")}>
            {cardValue(person.registryEntity, missing.has("registryEntity"))}
          </Field>
          <Field label="Nome completo" missing={missing.has("fullName")}>
            {cardValue(person.fullName, missing.has("fullName"))}
          </Field>
          <Field label="CPF" missing={missing.has("cpf")}>{cardValue(person.cpf, missing.has("cpf"))}</Field>
          <Field label="Nacionalidade" missing={missing.has("nationality")}>
            {cardValue(person.nationality, missing.has("nationality"))}
          </Field>
          <Field label="Naturalidade">{value(person.birthplace)}</Field>
          <Field label="Data de nascimento" missing={missing.has("birthDate")}>
            {cardValue(person.birthDate, missing.has("birthDate"))}
          </Field>
          <Field label="Filiação" missing={missing.has("parentage")}>
            {cardValue(person.parentage, missing.has("parentage"))}
          </Field>
          <div className="sm:col-span-2">
            <p className={`text-[11px] uppercase tracking-[0.12em] ${missing.has("photoCard") ? "text-[#b42318]" : "text-mist-dim"}`}>
              Foto 3x4
            </p>
            {missing.has("photoCard") ? (
              <span className="text-sm text-[#b42318]">Falta</span>
            ) : (
              <Photo
                src={`/api/admin/associados/${person.id}/retrato?tipo=carteira`}
                alt={`Foto 3x4 de ${person.journalistName}`}
              />
            )}
          </div>
          <AssociateCardActions id={person.id} gaps={person.cardGaps} ready={person.cardGaps.length === 0} />
        </Card>
        );
      })}
    </div>
  );
}

export async function AssociateColumnList() {
  const people = await loadOpenAssociates();
  return (
    <div className="space-y-4">
      {people.map((person) => (
        <Card key={person.id} person={person}>
          <Field label="Nome completo">{value(person.fullName)}</Field>
          <Field label="Nome de jornalista">{value(person.journalistName)}</Field>
          <Field label="E-mail">{value(person.email)}</Field>
          <Field label="Minibio">{value(person.bio)}</Field>
          <div className="sm:col-span-2">
            <p className="text-[11px] uppercase tracking-[0.12em] text-mist-dim">Foto página de colunista</p>
            <Photo src={person.columnPhotoUrl} alt={`Foto de colunista de ${person.journalistName}`} />
          </div>
        </Card>
      ))}
    </div>
  );
}

export async function AssociateQrList() {
  const people = await loadOpenAssociates();
  return (
    <div className="space-y-4">
      {people.map((person) => (
        <Card key={person.id} person={person}>
          <Field label="Nome completo">{value(person.fullName)}</Field>
          <Field label="Nome de jornalista">{value(person.journalistName)}</Field>
          <div className="sm:col-span-2">
            <p className="text-[11px] uppercase tracking-[0.12em] text-mist-dim">Link QR Code</p>
            <a href={person.qrPath} className="mt-0.5 block break-all text-sm text-gold" target="_blank" rel="noreferrer">
              {person.qrUrl}
            </a>
          </div>
        </Card>
      ))}
    </div>
  );
}
