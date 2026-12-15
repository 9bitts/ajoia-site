"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { associateCategories, maritalStatuses } from "@/lib/associate";

const fieldClass =
  "mt-2 w-full border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-gold/60";

type Ficha = {
  id: string;
  fullName: string;
  professionalName: string;
  cpf: string | null;
  nationality: string;
  birthplace: string;
  maritalStatus: string;
  birthDate: string;
  profession: string;
  professionalRegistry: string;
  registryEntity: string;
  address: string;
  parentage: string;
  email: string | null;
  bio: string;
  outlets: string;
  socialProfiles: string;
  activeOutlets: string;
  identityNumber: string;
  category: string;
  registrationNumber: string;
  deceased: boolean;
  cancelled: boolean;
  licensed: boolean;
};

export function AssociateEditor({ ficha }: { ficha: Ficha }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const body: Record<string, unknown> = { action: "update" };
    for (const [key, value] of data.entries()) body[key] = value;
    body.deceased = data.get("deceased") === "on";
    body.cancelled = data.get("cancelled") === "on";
    body.licensed = data.get("licensed") === "on";
    const res = await fetch(`/api/admin/associados/${ficha.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(json.error || "Não foi possível salvar a ficha.");
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 border border-white/10 p-5">
      <h2 className="font-display text-2xl text-white">Dados da ficha</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Nome completo</span>
          <input name="fullName" defaultValue={ficha.fullName} required className={fieldClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Nome profissional</span>
          <input name="professionalName" defaultValue={ficha.professionalName} required className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">CPF</span>
          <input name="cpf" defaultValue={ficha.cpf || ""} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">E-mail</span>
          <input name="email" type="email" defaultValue={ficha.email || ""} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Nacionalidade</span>
          <input name="nationality" defaultValue={ficha.nationality} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Naturalidade</span>
          <input name="birthplace" defaultValue={ficha.birthplace} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Estado civil</span>
          <select name="maritalStatus" defaultValue={ficha.maritalStatus} className={fieldClass}>
            <option value="">Não informado</option>
            {maritalStatuses.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Nascimento</span>
          <input name="birthDate" type="date" defaultValue={ficha.birthDate} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Profissão</span>
          <input name="profession" defaultValue={ficha.profession} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Identidade</span>
          <input name="identityNumber" defaultValue={ficha.identityNumber} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Registro profissional</span>
          <input name="professionalRegistry" defaultValue={ficha.professionalRegistry} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Entidade do registro</span>
          <input name="registryEntity" defaultValue={ficha.registryEntity} className={fieldClass} />
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Categoria</span>
          <select name="category" defaultValue={ficha.category} className={fieldClass}>
            <option value="">Sem categoria</option>
            {associateCategories.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Número</span>
          <input name="registrationNumber" defaultValue={ficha.registrationNumber} className={fieldClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Endereço</span>
          <textarea name="address" defaultValue={ficha.address} rows={2} className={fieldClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Filiação</span>
          <input name="parentage" defaultValue={ficha.parentage} className={fieldClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Minibio</span>
          <textarea name="bio" defaultValue={ficha.bio} rows={3} maxLength={250} className={fieldClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Veículos e mídias próprias</span>
          <textarea name="outlets" defaultValue={ficha.outlets} rows={2} className={fieldClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Redes sociais</span>
          <textarea name="socialProfiles" defaultValue={ficha.socialProfiles} rows={2} className={fieldClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Veículos em que atua</span>
          <textarea name="activeOutlets" defaultValue={ficha.activeOutlets} rows={2} className={fieldClass} />
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-mist-muted">
        <label className="flex items-center gap-2">
          <input name="deceased" type="checkbox" defaultChecked={ficha.deceased} />
          Falecido
        </label>
        <label className="flex items-center gap-2">
          <input name="cancelled" type="checkbox" defaultChecked={ficha.cancelled} />
          Cancelado
        </label>
        <label className="flex items-center gap-2">
          <input name="licensed" type="checkbox" defaultChecked={ficha.licensed} />
          Licenciado
        </label>
      </div>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="btn-primary min-h-11 px-5 text-xs uppercase tracking-[0.14em] disabled:opacity-50"
      >
        {saving ? "Salvando…" : "Salvar ficha"}
      </button>
    </form>
  );
}

export function AssociateFiles({
  id,
  documents,
  photoCard,
  photoColumn,
}: {
  id: string;
  documents: { id: string; label: string }[];
  photoCard: boolean;
  photoColumn: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const file = (tipo: string) => `/api/admin/associados/${id}/arquivo?tipo=${tipo}`;
  const docFile = (docId: string) => `/api/admin/associados/${id}/arquivo?doc=${docId}`;

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("upload");
    setError("");
    const res = await fetch(`/api/admin/associados/${id}/arquivo`, {
      method: "POST",
      body: new FormData(event.currentTarget),
    });
    const json = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) {
      setError(json.error || "Não foi possível guardar o arquivo.");
      return;
    }
    event.currentTarget.reset();
    router.refresh();
  }

  async function remove(docId: string) {
    setBusy(docId);
    setError("");
    const res = await fetch(`/api/admin/associados/${id}/arquivo?doc=${docId}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) {
      setError(json.error || "Não foi possível remover o arquivo.");
      return;
    }
    router.refresh();
  }

  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl text-white">Documentos e fotos</h2>
      <div className="flex flex-wrap gap-3 text-sm">
        {photoCard ? (
          <a href={file("carteira")} target="_blank" rel="noreferrer" className="text-gold hover:text-white">
            Ver foto 3x4
          </a>
        ) : null}
        {photoColumn ? (
          <a href={file("coluna")} target="_blank" rel="noreferrer" className="text-gold hover:text-white">
            Ver foto de colunista
          </a>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {documents.map((doc) => (
          <div key={doc.id} className="flex items-center justify-between gap-3 border border-white/15 px-4 py-4">
            <a href={docFile(doc.id)} target="_blank" rel="noreferrer" className="text-sm text-gold hover:text-white">
              Ver {doc.label || "documento"}
            </a>
            <button
              type="button"
              disabled={busy === doc.id}
              onClick={() => void remove(doc.id)}
              className="text-[11px] uppercase tracking-[0.14em] text-mist-dim hover:text-white"
            >
              Remover
            </button>
          </div>
        ))}
      </div>
      <form onSubmit={upload} className="grid gap-3 border border-white/10 p-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Tipo</span>
          <select name="tipo" className={fieldClass} defaultValue="documento">
            <option value="documento">Documento</option>
            <option value="registro">Registro profissional</option>
            <option value="carteira">Foto 3x4</option>
            <option value="coluna">Foto de colunista</option>
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Nome na ficha</span>
          <input name="label" placeholder="CNH, RG, registro" className={fieldClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Arquivo</span>
          <input name="file" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-2 block text-sm text-mist-muted" />
        </label>
        {error ? <p className="text-sm text-red-300 sm:col-span-2">{error}</p> : null}
        <button
          type="submit"
          disabled={busy === "upload"}
          className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white disabled:opacity-50"
        >
          {busy === "upload" ? "Enviando…" : "Anexar"}
        </button>
      </form>
    </section>
  );
}

export type ColumnAccount = {
  id: string;
  name: string;
  email: string;
  slug: string;
  active: boolean;
  approved: boolean;
};

export function AssociateColumnDesk({
  id,
  linked,
  suggestions,
}: {
  id: string;
  linked: ColumnAccount | null;
  suggestions: ColumnAccount[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState("");

  async function send(body: Record<string, string>) {
    setBusy(body.action);
    setError("");
    const res = await fetch(`/api/admin/associados/${id}/coluna`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) {
      setError(json.error || "Não foi possível atualizar a coluna.");
      return;
    }
    if (json.password) setPassword(json.password);
    router.refresh();
  }

  return (
    <section className="space-y-4 border border-white/10 p-5">
      <h2 className="font-display text-2xl text-white">Coluna</h2>
      {linked ? (
        <div className="space-y-3 text-sm text-mist-muted">
          <p>
            Ligado a <span className="text-white">{linked.name}</span> ({linked.email}).{" "}
            {linked.active ? "Conta ativa." : "Conta desligada."}{" "}
            {linked.approved ? "Aprovada para o site." : "Ainda não aprovada em Contas."}
          </p>
          <p>
            <a href={`/admin/colunistas/${linked.slug}`} className="text-gold hover:text-white">
              Abrir na mesa de colunistas
            </a>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void send({ action: linked.active ? "pause" : "resume" })}
              className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white disabled:opacity-50"
            >
              {linked.active ? "Desligar coluna" : "Religar coluna"}
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void send({ action: "unlink" })}
              className="border border-white/20 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-mist-dim disabled:opacity-50"
            >
              Tirar o vínculo
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-mist-muted">
            Esta pessoa não é colunista. Criar a conta não publica a página. Ela nasce desligada até ser aprovada em Contas.
          </p>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void send({ action: "create" })}
            className="border border-gold/50 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-gold disabled:opacity-50"
          >
            {busy === "create" ? "Criando…" : "Tornar colunista"}
          </button>
          {suggestions.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Contas parecidas</p>
              {suggestions.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-mist-muted">
                    {item.name} · {item.email}
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void send({ action: "link", userId: item.id })}
                    className="text-[11px] uppercase tracking-[0.14em] text-gold"
                  >
                    Ligar
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}
      {password ? (
        <p className="text-sm text-amber-200">
          Senha inicial, mostrada uma vez: <span className="text-white">{password}</span>. A pessoa troca no primeiro acesso.
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
    </section>
  );
}

export function AssociateCreateForm({
  userId = "",
  fullName = "",
  professionalName = "",
  email = "",
}: {
  userId?: string;
  fullName?: string;
  professionalName?: string;
  email?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {};
    for (const [key, value] of data.entries()) body[key] = value;
    const res = await fetch("/api/admin/associados", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok || !json.id) {
      setError(json.error || "Não foi possível criar a ficha.");
      return;
    }
    router.push(`/admin/associados/${json.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 max-w-xl space-y-4">
      {userId ? <input type="hidden" name="userId" value={userId} /> : null}
      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Nome completo</span>
        <input name="fullName" required defaultValue={fullName} className={fieldClass} />
      </label>
      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Nome profissional</span>
        <input name="professionalName" required defaultValue={professionalName} className={fieldClass} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Categoria</span>
          <select name="category" className={fieldClass} defaultValue="">
            <option value="">Definir depois</option>
            {associateCategories.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Número</span>
          <input name="registrationNumber" className={fieldClass} />
        </label>
      </div>
      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">E-mail</span>
        <input name="email" type="email" defaultValue={email} className={fieldClass} />
      </label>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="btn-primary min-h-11 px-5 text-xs uppercase tracking-[0.14em] disabled:opacity-50"
      >
        {saving ? "Criando…" : "Criar ficha"}
      </button>
    </form>
  );
}
