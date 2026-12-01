import Link from "next/link";
import { ColumnistAvatar } from "@/components/ColumnistAvatar";
import type { PublicColumnist } from "@/lib/articles";

export function PersonCard({
  columnist,
  compact = false,
}: {
  columnist: PublicColumnist;
  compact?: boolean;
}) {
  const featured = Boolean(columnist.featured);
  return (
    <Link
      href={`/colunistas/${columnist.slug}`}
      className={`person-card${featured ? " is-featured" : ""}${compact ? " is-compact" : ""}`}
    >
      <ColumnistAvatar
        name={columnist.name}
        avatarUrl={columnist.avatarUrl}
        size={compact ? "sm" : "md"}
      />
      <span className="person-card-copy">
        <span className="person-card-name">{columnist.name}</span>
        <span className="kicker">{columnist.role}</span>
        <span className="person-rule" aria-hidden="true" />
        {columnist.bio ? <span className="person-card-bio">{columnist.bio}</span> : null}
      </span>
    </Link>
  );
}
