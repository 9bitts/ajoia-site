"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ArticleStatusValue } from "@/lib/editorial";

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
  whenLabel,
  late = false,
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
  whenLabel: string;
  late?: boolean;
}) {
  const router = useRouter();
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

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
      <td data-label="Data" className={late ? "desk-late" : undefined}>
        {whenLabel}
      </td>
    </tr>
  );
}
