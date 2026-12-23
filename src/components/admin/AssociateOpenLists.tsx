import type { ReactNode } from "react";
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="text-sm leading-relaxed text-mist-muted">
      <span className="text-[11px] uppercase tracking-[0.12em] text-mist-dim">{label}</span>
      <span className="mt-0.5 block text-[var(--text)]">{children}</span>
    </p>
  );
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
      {people.map((person) => (
        <Card key={person.id} person={person}>
          <Field label="Nº do registro">{value(person.registrationNumber)}</Field>
          <Field label="Nome de jornalista">{value(person.journalistName)}</Field>
          <Field label="Categoria de associado">{value(person.category)}</Field>
          <Field label="Profissão">{value(person.profession)}</Field>
          <Field label="Nome completo">{value(person.fullName)}</Field>
          <Field label="CPF">{value(person.cpf)}</Field>
          <Field label="Nacionalidade">{value(person.nationality)}</Field>
          <Field label="Naturalidade">{value(person.birthplace)}</Field>
          <Field label="Data de nascimento">{value(person.birthDate)}</Field>
          <Field label="Filiação">{value(person.parentage)}</Field>
          <div className="sm:col-span-2">
            <p className="text-[11px] uppercase tracking-[0.12em] text-mist-dim">Foto 3x4</p>
            <Photo
              src={person.photoCard ? `/api/admin/associados/${person.id}/retrato?tipo=carteira` : ""}
              alt={`Foto 3x4 de ${person.journalistName}`}
            />
          </div>
        </Card>
      ))}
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
