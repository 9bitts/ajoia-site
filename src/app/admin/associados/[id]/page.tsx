import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { AssociateGateForm } from "@/components/admin/AssociateGateForm";
import { AssociateReviewForm } from "@/components/admin/AssociateReviewForm";
import {
  associateCategoryLabel,
  associateChecklist,
  associateGapCount,
  associateStatusLabel,
  formatCpf,
} from "@/lib/associate";
import { associateDeskOpen } from "@/lib/associate-gate";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

function textBlock(label: string, value: string | null) {
  if (!value?.trim()) return null;
  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-white">{value}</p>
    </div>
  );
}

export default async function AssociateDossierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");
  if (!(await associateDeskOpen(session.user.id))) {
    return (
      <div>
        <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">Associação</p>
        <h1 className="mt-2 font-display text-4xl text-white">Associados</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-mist-muted">
          Digite a senha das fichas para abrir este cadastro.
        </p>
        <AssociateGateForm />
      </div>
    );
  }

  const { id } = await params;
  const item = await prisma.associateApplication.findUnique({
    where: { id },
    include: { documents: { orderBy: { createdAt: "asc" } } },
  });
  if (!item) notFound();

  const file = (tipo: string) => `/api/admin/associados/${item.id}/arquivo?tipo=${tipo}`;
  const docFile = (docId: string) => `/api/admin/associados/${item.id}/arquivo?doc=${docId}`;
  const birth = item.birthDate ? formatDate(item.birthDate.toISOString().slice(0, 10)) : "";
  const checklist = associateChecklist({ ...item, documentCount: item.documents.length });
  const gaps = associateGapCount(checklist);

  return (
    <div>
      <Link href="/admin/associados" className="desk-back">
        ← Associados
      </Link>
      <header className="mt-4">
        <p className="text-[11px] uppercase tracking-[0.22em] text-mist-dim">
          {item.registrationNumber ? `${item.registrationNumber} · ` : ""}
          {associateStatusLabel(item.status)}
          {item.category ? ` · ${associateCategoryLabel(item.category)}` : ""}
          {item.deceased ? " · Falecido" : ""}
          {item.cancelled ? " · Cancelado" : ""}
          {gaps > 0 ? ` · Faltam ${gaps}` : " · Ficha completa"}
        </p>
        <h1 className="mt-2 font-display text-4xl text-white">
          {item.registrationNumber ? (
            <span className="mr-3 text-gold">{item.registrationNumber}</span>
          ) : null}
          {item.professionalName}
        </h1>
        <p className="mt-2 text-sm text-mist-muted">{item.fullName}</p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-8">
          <section className="grid gap-4 sm:grid-cols-2">
            {item.photoCardKey ? (
              <a href={file("carteira")} target="_blank" rel="noreferrer">
                <figure>
                  <img
                    src={file("carteira")}
                    alt={`Foto 3x4 de ${item.professionalName}`}
                    className="max-h-72 w-full border border-white/10 object-cover object-top"
                  />
                  <figcaption className="mt-2 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                    Foto 3x4
                  </figcaption>
                </figure>
              </a>
            ) : null}
            {item.photoColumnKey ? (
              <a href={file("coluna")} target="_blank" rel="noreferrer">
                <figure>
                  <img
                    src={file("coluna")}
                    alt={`Foto de colunista de ${item.professionalName}`}
                    className="max-h-72 w-full border border-white/10 object-cover object-top"
                  />
                  <figcaption className="mt-2 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                    Foto de colunista
                  </figcaption>
                </figure>
              </a>
            ) : null}
          </section>

          {item.documents.length > 0 ? (
            <section>
              <h2 className="font-display text-2xl text-white">Documentos</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {item.documents.map((doc) => (
                  <a key={doc.id} href={docFile(doc.id)} target="_blank" rel="noreferrer">
                    <figure>
                      <img
                        src={docFile(doc.id)}
                        alt={doc.label}
                        className="max-h-80 w-full border border-white/10 bg-black/20 object-contain"
                      />
                      <figcaption className="mt-2 text-[11px] uppercase tracking-[0.14em] text-mist-dim">
                        {doc.label}
                      </figcaption>
                    </figure>
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          <section className="grid gap-5 sm:grid-cols-2">
            {textBlock("CPF", item.cpf ? formatCpf(item.cpf) : "")}
            {textBlock("Identidade", item.identityNumber)}
            {textBlock("Nacionalidade", item.nationality)}
            {textBlock("Naturalidade", item.birthplace)}
            {textBlock("Estado civil", item.maritalStatus)}
            {textBlock("Nascimento", birth)}
            {textBlock("Profissão", item.profession)}
            {textBlock("Registro profissional", item.professionalRegistry)}
            {textBlock("Entidade do registro", item.registryEntity)}
            {textBlock("Filiação", item.parentage)}
            {textBlock("E-mail", item.email)}
          </section>
          {textBlock("Endereço", item.address)}
          {textBlock("Minibio", item.bio)}
          {textBlock("Veículos e mídias próprias", item.outlets)}
          {textBlock("Redes sociais", item.socialProfiles)}
          {textBlock("Veículos em que atua", item.activeOutlets)}

          <section>
            <h2 className="font-display text-2xl text-white">O que a ficha tem</h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {checklist.map((entry) => (
                <li key={entry.label} className="text-sm">
                  <span className={entry.filled ? "text-emerald-300" : "text-amber-200"}>
                    {entry.filled ? "Tem" : "Falta"}
                  </span>
                  <span className="text-mist-muted">
                    {" "}
                    · {entry.label}
                    {entry.optional ? " (opcional)" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="flex flex-wrap gap-3 text-sm">
            {item.identityDocumentKey ? (
              <a href={file("documento")} className="text-gold hover:text-white" target="_blank" rel="noreferrer">
                Documento enviado no convite
              </a>
            ) : null}
            {item.registryDocumentKey ? (
              <a href={file("registro")} className="text-gold hover:text-white" target="_blank" rel="noreferrer">
                Registro profissional
              </a>
            ) : null}
          </section>
        </div>

        <AssociateReviewForm
          id={item.id}
          status={item.status}
          category={item.category || ""}
          registrationNumber={item.registrationNumber}
          refusalNote={item.refusalNote}
        />
      </div>
    </div>
  );
}
