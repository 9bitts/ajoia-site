"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadMedia } from "@/lib/upload-client";
import { bookBindings, storeFormats, storeKinds, storeStatuses } from "@/lib/store-input";
import { bindingLabel, centsToInput, formatLabel, kindLabel, statusLabel } from "@/lib/store-format";

const field =
  "w-full border border-white/15 bg-black/40 px-4 py-3 text-white outline-none focus:border-mist/50";

export type StoreItemFormValue = {
  id?: string;
  kind: string;
  name: string;
  slug: string;
  synopsis: string;
  description: string;
  priceCents: number;
  coverUrl: string | null;
  coverAlt: string;
  status: string;
  featured: boolean;
  weightGrams: number;
  widthCm: number;
  heightCm: number;
  depthCm: number;
  isbn13: string | null;
  authors: string;
  publisher: string;
  edition: string;
  year: number | null;
  pages: number | null;
  language: string;
  binding: string | null;
  categoryId: string | null;
  authorId: string | null;
  format: string;
  digitalPriceCents: number | null;
  digitalFileUrl: string | null;
  backCoverUrl: string | null;
  backCoverAlt: string;
  libraryRecord: string;
  promoPriceCents: number | null;
  promoUntil: string;
  runtimeMinutes: number | null;
  comboParts: Array<{ itemId: string; quantity: number }>;
};

type Option = { id: string; name: string };
type AuthorOption = Option & { state: string };

export function StoreItemForm({
  initial,
  categories,
  authors,
  catalog,
}: {
  initial?: StoreItemFormValue;
  categories: Option[];
  authors: AuthorOption[];
  catalog: Option[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState(initial?.kind || "LIVRO");
  const [format, setFormat] = useState(initial?.format || "IMPRESSO");
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl || "");
  const [backCoverUrl, setBackCoverUrl] = useState(initial?.backCoverUrl || "");
  const [digitalFileUrl, setDigitalFileUrl] = useState(initial?.digitalFileUrl || "");
  const [comboParts, setComboParts] = useState(initial?.comboParts || []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState("");

  async function onImage(file: File | undefined, target: "cover" | "back") {
    if (!file) return;
    setUploading(target);
    setError("");
    try {
      const uploaded = await uploadMedia(file);
      if (target === "cover") setCoverUrl(uploaded.url);
      else setBackCoverUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro no envio da imagem.");
    } finally {
      setUploading("");
    }
  }

  async function onDigital(file: File | undefined) {
    if (!file) return;
    setUploading("digital");
    setError("");
    try {
      const body = new FormData();
      body.set("file", file);
      const res = await fetch("/api/livraria/arquivo", { method: "POST", body });
      const json = (await res.json().catch(() => null)) as { key?: string; error?: string } | null;
      if (!res.ok || !json?.key) throw new Error(json?.error || "Não foi possível guardar o arquivo.");
      setDigitalFileUrl(json.key);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro no arquivo digital.");
    } finally {
      setUploading("");
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const payload = {
      kind,
      format,
      name: String(data.get("name") || ""),
      slug: String(data.get("slug") || ""),
      synopsis: String(data.get("synopsis") || ""),
      description: String(data.get("description") || ""),
      price: String(data.get("price") || ""),
      digitalPrice: String(data.get("digitalPrice") || ""),
      promoPrice: String(data.get("promoPrice") || ""),
      promoUntil: String(data.get("promoUntil") || ""),
      stock: initial ? undefined : String(data.get("stock") || "0"),
      coverUrl: coverUrl || null,
      coverAlt: String(data.get("coverAlt") || ""),
      backCoverUrl: backCoverUrl || null,
      backCoverAlt: String(data.get("backCoverAlt") || ""),
      digitalFileUrl: digitalFileUrl || null,
      status: String(data.get("status") || "DRAFT"),
      featured: data.get("featured") === "on",
      weightGrams: String(data.get("weightGrams") || "0"),
      widthCm: String(data.get("widthCm") || "0"),
      heightCm: String(data.get("heightCm") || "0"),
      depthCm: String(data.get("depthCm") || "0"),
      categoryId: String(data.get("categoryId") || ""),
      authorId: String(data.get("authorId") || ""),
      libraryRecord: String(data.get("libraryRecord") || ""),
      runtimeMinutes: String(data.get("runtimeMinutes") || ""),
      isbn13: String(data.get("isbn13") || ""),
      authors: String(data.get("authors") || ""),
      publisher: String(data.get("publisher") || ""),
      edition: String(data.get("edition") || ""),
      year: String(data.get("year") || ""),
      pages: String(data.get("pages") || ""),
      language: String(data.get("language") || ""),
      binding: String(data.get("binding") || ""),
      comboParts,
    };

    const res = await fetch(initial?.id ? `/api/livraria/itens/${initial.id}` : "/api/livraria/itens", {
      method: initial?.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => null)) as { error?: string; item?: { id: string } } | null;
    setLoading(false);
    if (!res.ok || !json?.item) {
      setError(json?.error || "Não foi possível salvar.");
      return;
    }
    router.push(`/admin/livraria/itens/${json.item.id}`);
    router.refresh();
  }

  async function onDelete() {
    if (!initial?.id) return;
    if (!window.confirm("Apagar este item da livraria?")) return;
    setLoading(true);
    const res = await fetch(`/api/livraria/itens/${initial.id}`, { method: "DELETE" });
    setLoading(false);
    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(json?.error || "Não foi possível apagar.");
      return;
    }
    router.push("/admin/livraria");
    router.refresh();
  }

  const printed = kind === "LIVRO" || kind === "REVISTA";
  const choices = catalog.filter((item) => item.id !== initial?.id);

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-sm text-mist-muted">
          Tipo
          <select value={kind} onChange={(event) => setKind(event.target.value)} className={`${field} mt-2`}>
            {storeKinds.map((value) => (
              <option key={value} value={value}>
                {kindLabel[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-mist-muted">
          Situação
          <select name="status" defaultValue={initial?.status || "DRAFT"} className={`${field} mt-2`}>
            {storeStatuses.map((value) => (
              <option key={value} value={value}>
                {statusLabel[value]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block text-sm text-mist-muted">
        Associado que vende
        <select name="authorId" defaultValue={initial?.authorId || ""} className={`${field} mt-2`}>
          <option value="">Escolher associado</option>
          {authors.map((author) => (
            <option key={author.id} value={author.id}>
              {author.name}
              {author.state ? ` · ${author.state}` : ""}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-mist-dim">
        A cobrança do livro cai na conta Mercado Pago ligada a este associado. Ele recebe 100% da obra e do
        frete e depois envia à Ajoia, manualmente, 40% da obra (20% associação, 15% TI, 5% marketing) mais o frete.
      </p>

      <label className="block text-sm text-mist-muted">
        Formato
        <select value={format} onChange={(event) => setFormat(event.target.value)} className={`${field} mt-2`}>
          {storeFormats.map((value) => (
            <option key={value} value={value}>
              {formatLabel[value]}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm text-mist-muted">
        Título
        <input name="name" required defaultValue={initial?.name || ""} className={`${field} mt-2`} />
      </label>
      <label className="block text-sm text-mist-muted">
        Endereço (opcional)
        <input
          name="slug"
          defaultValue={initial?.slug || ""}
          placeholder="deixa em branco para gerar a partir do título"
          className={`${field} mt-2`}
        />
      </label>
      <label className="block text-sm text-mist-muted">
        Sinopse
        <textarea name="synopsis" rows={4} maxLength={600} defaultValue={initial?.synopsis || ""} className={`${field} mt-2`} />
      </label>
      <label className="block text-sm text-mist-muted">
        Descrição e características
        <textarea name="description" rows={6} defaultValue={initial?.description || ""} className={`${field} mt-2`} />
      </label>

      <div className="grid gap-4 md:grid-cols-2">
        {format !== "DIGITAL" && (
          <label className="block text-sm text-mist-muted">
            Preço impresso (R$)
            <input
              name="price"
              required
              inputMode="decimal"
              defaultValue={initial ? centsToInput(initial.priceCents) : ""}
              placeholder="49,90"
              className={`${field} mt-2`}
            />
          </label>
        )}
        {format !== "IMPRESSO" && (
          <label className="block text-sm text-mist-muted">
            Preço digital (R$)
            <input
              name="digitalPrice"
              required
              inputMode="decimal"
              defaultValue={initial?.digitalPriceCents != null ? centsToInput(initial.digitalPriceCents) : ""}
              placeholder="29,90"
              className={`${field} mt-2`}
            />
          </label>
        )}
        {format === "DIGITAL" && (
          <input type="hidden" name="price" value={initial ? centsToInput(initial.priceCents) : "0"} />
        )}
        <label className="block text-sm text-mist-muted">
          Promoção (R$, opcional)
          <input
            name="promoPrice"
            inputMode="decimal"
            defaultValue={initial?.promoPriceCents != null ? centsToInput(initial.promoPriceCents) : ""}
            placeholder="39,90"
            className={`${field} mt-2`}
          />
        </label>
        <label className="block text-sm text-mist-muted">
          Promoção até
          <input name="promoUntil" type="date" defaultValue={initial?.promoUntil || ""} className={`${field} mt-2`} />
        </label>
        <label className="block text-sm text-mist-muted">
          Categoria
          <select name="categoryId" defaultValue={initial?.categoryId || ""} className={`${field} mt-2`}>
            <option value="">Sem categoria</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!initial && format !== "DIGITAL" && (
        <label className="block text-sm text-mist-muted">
          Estoque inicial
          <input name="stock" type="number" min={0} defaultValue={0} className={`${field} mt-2`} />
        </label>
      )}

      <label className="flex items-center gap-2 text-sm text-mist-muted">
        <input type="checkbox" name="featured" defaultChecked={initial?.featured || false} />
        Destacar na vitrine
      </label>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 border border-white/10 p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Capa</p>
          {coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverUrl} alt="" className="h-40 w-28 object-cover" />
          )}
          <input type="file" accept="image/*" onChange={(event) => onImage(event.target.files?.[0], "cover")} className="text-sm text-mist-muted" />
          <label className="block text-sm text-mist-muted">
            Texto alternativo
            <input name="coverAlt" defaultValue={initial?.coverAlt || ""} className={`${field} mt-2`} />
          </label>
        </div>
        <div className="space-y-3 border border-white/10 p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Contracapa</p>
          {backCoverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={backCoverUrl} alt="" className="h-40 w-28 object-cover" />
          )}
          <input type="file" accept="image/*" onChange={(event) => onImage(event.target.files?.[0], "back")} className="text-sm text-mist-muted" />
          <label className="block text-sm text-mist-muted">
            Texto alternativo
            <input name="backCoverAlt" defaultValue={initial?.backCoverAlt || ""} className={`${field} mt-2`} />
          </label>
          {backCoverUrl && (
            <button type="button" onClick={() => setBackCoverUrl("")} className="text-xs uppercase tracking-[0.14em] text-mist-dim hover:text-white">
              Remover contracapa
            </button>
          )}
        </div>
      </div>

      {format !== "IMPRESSO" && (
        <div className="space-y-3 border border-white/10 p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Arquivo digital</p>
          <p className="text-xs text-mist-dim">PDF ou EPUB até 40 MB. Vídeo até 200 MB. O comprador só baixa depois do pagamento.</p>
          <input type="file" accept=".pdf,.epub,video/mp4,video/webm" onChange={(event) => onDigital(event.target.files?.[0])} className="text-sm text-mist-muted" />
          {digitalFileUrl && <p className="text-sm text-white">Arquivo guardado.</p>}
          <label className="block text-sm text-mist-muted">
            Ou um endereço https
            <input
              value={digitalFileUrl.startsWith("https://") ? digitalFileUrl : ""}
              onChange={(event) => setDigitalFileUrl(event.target.value.trim())}
              placeholder="https://"
              className={`${field} mt-2`}
            />
          </label>
        </div>
      )}

      {format !== "DIGITAL" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-sm text-mist-muted">
            Peso (g)
            <input name="weightGrams" type="number" min={0} defaultValue={initial?.weightGrams || 0} className={`${field} mt-2`} />
          </label>
          <label className="block text-sm text-mist-muted">
            Largura (cm)
            <input name="widthCm" type="number" min={0} defaultValue={initial?.widthCm || 0} className={`${field} mt-2`} />
          </label>
          <label className="block text-sm text-mist-muted">
            Altura (cm)
            <input name="heightCm" type="number" min={0} defaultValue={initial?.heightCm || 0} className={`${field} mt-2`} />
          </label>
          <label className="block text-sm text-mist-muted">
            Profundidade (cm)
            <input name="depthCm" type="number" min={0} defaultValue={initial?.depthCm || 0} className={`${field} mt-2`} />
          </label>
        </div>
      )}

      {printed && (
        <div className="space-y-4 border border-white/10 p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Ficha</p>
          {kind === "LIVRO" && (
            <label className="block text-sm text-mist-muted">
              ISBN-13
              <input name="isbn13" defaultValue={initial?.isbn13 || ""} placeholder="9786550000000" className={`${field} mt-2`} />
            </label>
          )}
          <label className="block text-sm text-mist-muted">
            Crédito na capa
            <input name="authors" required={kind === "LIVRO"} defaultValue={initial?.authors || ""} className={`${field} mt-2`} />
          </label>
          <label className="block text-sm text-mist-muted">
            Registro na Biblioteca Nacional
            <input name="libraryRecord" defaultValue={initial?.libraryRecord || ""} className={`${field} mt-2`} />
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-sm text-mist-muted">
              Editora
              <input name="publisher" defaultValue={initial?.publisher || ""} className={`${field} mt-2`} />
            </label>
            <label className="block text-sm text-mist-muted">
              Edição
              <input name="edition" defaultValue={initial?.edition || ""} className={`${field} mt-2`} />
            </label>
            <label className="block text-sm text-mist-muted">
              Ano
              <input name="year" type="number" defaultValue={initial?.year ?? ""} className={`${field} mt-2`} />
            </label>
            <label className="block text-sm text-mist-muted">
              Páginas
              <input name="pages" type="number" defaultValue={initial?.pages ?? ""} className={`${field} mt-2`} />
            </label>
            <label className="block text-sm text-mist-muted">
              Idioma
              <input name="language" defaultValue={initial?.language || "Português"} className={`${field} mt-2`} />
            </label>
            <label className="block text-sm text-mist-muted">
              Capa
              <select name="binding" defaultValue={initial?.binding || ""} className={`${field} mt-2`}>
                <option value="">Não informado</option>
                {bookBindings.map((value) => (
                  <option key={value} value={value}>
                    {bindingLabel[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {kind === "DOCUMENTARIO" && (
        <label className="block text-sm text-mist-muted">
          Duração (minutos)
          <input name="runtimeMinutes" type="number" min={1} defaultValue={initial?.runtimeMinutes ?? ""} className={`${field} mt-2`} />
        </label>
      )}

      <div className="space-y-3 border border-white/10 p-4">
        <p className="text-[11px] uppercase tracking-[0.16em] text-mist-dim">Combo</p>
        <p className="text-xs text-mist-dim">Duas ou mais obras já cadastradas. O preço do combo é o deste item. O estoque sai de cada obra.</p>
        {choices.length === 0 && <p className="text-sm text-mist-muted">Cadastre outras obras antes de montar um combo.</p>}
        <ul className="space-y-2">
          {choices.map((item) => {
            const selected = comboParts.find((part) => part.itemId === item.id);
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-3 text-sm text-mist-muted">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(selected)}
                    onChange={(event) => {
                      setComboParts((current) =>
                        event.target.checked
                          ? [...current, { itemId: item.id, quantity: 1 }]
                          : current.filter((part) => part.itemId !== item.id),
                      );
                    }}
                  />
                  {item.name}
                </label>
                {selected && (
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={selected.quantity}
                    onChange={(event) =>
                      setComboParts((current) =>
                        current.map((part) =>
                          part.itemId === item.id ? { ...part, quantity: Math.max(1, Number(event.target.value) || 1) } : part,
                        ),
                      )
                    }
                    className="w-20 border border-white/15 bg-black/40 px-2 py-2 text-white"
                  />
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {uploading && <p className="text-sm text-mist-muted">Enviando…</p>}
      {error && <p className="text-sm text-red-300">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={loading || Boolean(uploading)} className="btn-primary text-xs uppercase tracking-[0.14em] disabled:opacity-50">
          {loading ? "Salvando…" : "Salvar"}
        </button>
        {initial?.id && (
          <button type="button" onClick={onDelete} disabled={loading} className="btn-ghost text-xs uppercase tracking-[0.14em]">
            Apagar
          </button>
        )}
      </div>
    </form>
  );
}
