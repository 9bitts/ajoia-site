import { ArticleClickRow } from "@/components/admin/ArticleClickRow";
import { articleStatusLabel, type ArticleStatusValue } from "@/lib/editorial";
import { saoPauloDay, formatDate } from "@/lib/format";
import { isSectionSlug, sectionMeta } from "@/lib/sections";

export type ArticleRow = {
  id: string;
  title: string;
  slug: string;
  section: string;
  status: ArticleStatusValue;
  publishedAt: Date | null;
  updatedAt: Date;
  authorName?: string;
  authorSlug?: string;
  whenLabel?: string;
  late?: boolean;
};

function sectionLabel(section: string) {
  return isSectionSlug(section) ? sectionMeta[section].label : section;
}

function when(article: ArticleRow) {
  if (article.whenLabel) return article.whenLabel;
  const iso = (article.publishedAt ?? article.updatedAt).toISOString();
  return formatDate(saoPauloDay(iso));
}

export function ArticleTable({
  rows,
  showAuthor = false,
  showSocial = false,
  allowDelete = false,
  empty,
}: {
  rows: ArticleRow[];
  showAuthor?: boolean;
  showSocial?: boolean;
  allowDelete?: boolean;
  empty: string;
}) {
  if (rows.length === 0) {
    return <p className="desk-empty">{empty}</p>;
  }

  return (
    <div className="desk-table desk-table-stack">
      <table>
        <thead>
          <tr>
            <th>Matéria</th>
            <th>Seção</th>
            <th>Status</th>
            {showAuthor && <th>Colunista</th>}
            <th>Data</th>
            {allowDelete && <th>Ação</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((article) => (
            <ArticleClickRow
              key={article.id}
              href={`/admin/artigos/${article.id}`}
              title={article.title}
              publicHref={article.status === "PUBLISHED" ? `/artigo/${article.slug}` : null}
              socialHref={
                showSocial && article.status === "PUBLISHED"
                  ? `/admin/artigos/${article.id}#redes`
                  : null
              }
              section={sectionLabel(article.section)}
              status={article.status}
              statusLabel={articleStatusLabel(article.status)}
              authorName={showAuthor ? article.authorName || "" : undefined}
              authorHref={
                showAuthor && article.authorSlug
                  ? `/admin/colunistas/${article.authorSlug}`
                  : null
              }
              whenLabel={when(article)}
              late={article.late}
              articleId={article.id}
              canDelete={allowDelete}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
