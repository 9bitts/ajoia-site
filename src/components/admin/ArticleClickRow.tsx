"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SeoBadge } from "@/components/admin/SeoBadge";
import type { ArticleStatusValue } from "@/lib/editorial";
import type { SeoTone } from "@/lib/seo-score";

function tone(status: ArticleStatusValue) {
  if (status === "PUBLISHED") return "published";
  if (status === "PENDING") return "pending";
  return "draft";
}

export function ArticleClickRow({
  href,
  title,
  publicHref,
  socialHref,
  section,
  status,
  statusLabel,
  authorName,
  authorHref,
  prep,
  position,
  whenLabel,
  late = false,
  articleId,
  canDelete = false,
}: {
  href: string;
  title: string;
  publicHref: string | null;
  socialHref: string | null;
  section: string;
  status: ArticleStatusValue;
  statusLabel: string;
  authorName?: string;
  authorHref?: string | null;
  prep?: { score: number; tone: SeoTone } | null;
  position?: string;
  whenLabel: string;
  late?: boolean;
  articleId?: string;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

  async function onDelete() {
    if (!articleId || deleting) return;
    if (!confirm("Excluir este artigo?")) return;
    setDeleting(true);
    const res = await fetch(`/api/articles/${articleId}`, { method: "DELETE" });
    setDeleting(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      window.alert(data?.error || "Não foi possível excluir.");
      return;
    }
    router.refresh();
  }

  return (
    <tr
      className={late ? "is-late cursor-pointer" : "cursor-pointer"}
      onClick={() => router.push(href)}
    >
      <td>
        <Link href={href} onClick={stop}>
          {title}
        </Link>
        {publicHref && (
          <a
            href={publicHref}
            target="_blank"
            rel="noreferrer"
            onClick={stop}
            className="desk-quiet"
          >
            ver
          </a>
        )}
        {socialHref && (
          <Link href={socialHref} onClick={stop} className="desk-quiet">
            redes
          </Link>
        )}
      </td>
      <td data-label="Seção">{section}</td>
      <td data-label="Status">
        <span className="desk-badge" data-status={tone(status)}>
          {statusLabel}
        </span>
      </td>
      {authorName !== undefined && (
        <td data-label="Colunista">
          {authorHref ? (
            <Link href={authorHref} onClick={stop}>
              {authorName}
            </Link>
          ) : (
            <span>{authorName}</span>
          )}
        </td>
      )}
      {prep !== undefined && (
        <td data-label="Preparo">
          {prep ? <SeoBadge score={prep.score} tone={prep.tone} /> : "—"}
        </td>
      )}
      {position !== undefined && <td data-label="Posição no Google">{position}</td>}
      <td data-label="Data" className={late ? "desk-late" : undefined}>
        {whenLabel}
      </td>
      {canDelete && (
        <td data-label="Ação">
          <button
            type="button"
            className="desk-delete"
            disabled={deleting}
            onClick={(event) => {
              stop(event);
              void onDelete();
            }}
          >
            {deleting ? "Excluindo…" : "Excluir"}
          </button>
        </td>
      )}
    </tr>
  );
}
