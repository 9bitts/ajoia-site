import Link from "next/link";
import { SearchFigures, searchPeriod } from "@/components/admin/SearchFigures";
import type { ArticleSearch } from "@/lib/search-desk";
import { formatCount, formatPosition, SEARCH_WINDOW_DAYS } from "@/lib/search-metrics";

function Empty({
  sync,
  isAdmin,
  noindex,
}: {
  sync: ArticleSearch["sync"];
  isAdmin: boolean;
  noindex: boolean;
}) {
  if (!sync.configured) {
    return isAdmin ? (
      <p className="desk-note">
        O Google Search Console ainda não está ligado. Depois da configuração, aqui
        aparecem posição média, cliques, impressões e as buscas que trouxeram leitores.{" "}
        <Link href="/admin/google" className="desk-inline">
          Ver como ligar
        </Link>
      </p>
    ) : (
      <p className="desk-note">
        Os números do Google aparecem aqui quando a redação ligar o Search Console.
      </p>
    );
  }
  if (!sync.syncedAt) {
    return (
      <p className="desk-note">
        {sync.error
          ? "A primeira coleta de números do Google falhou."
          : "A primeira coleta de números do Google ainda não rodou."}{" "}
        {isAdmin && (
          <Link href="/admin/google" className="desk-inline">
            Abrir o painel do Google
          </Link>
        )}
      </p>
    );
  }
  return (
    <p className="desk-note">
      {noindex
        ? "Esta matéria está marcada como “Não indexar” e fica fora do Google."
        : "O Google ainda não enviou números desta matéria. Os dados chegam com 2 a 3 dias de atraso e só aparecem depois que alguém vê a matéria numa busca."}
    </p>
  );
}

export function ArticleSearchPanel({
  search,
  isAdmin,
  noindex,
}: {
  search: ArticleSearch;
  isAdmin: boolean;
  noindex: boolean;
}) {
  const { sync, stats } = search;
  return (
    <section id="google" className="desk-card desk-seo" aria-labelledby="google-titulo">
      <h2 id="google-titulo" className="kicker">
        No Google{sync.syncedAt ? ` · ${searchPeriod(sync)}` : ""}
      </h2>
      {!stats ? (
        <Empty sync={sync} isAdmin={isAdmin} noindex={noindex} />
      ) : (
        <>
          <SearchFigures numbers={stats} trend={stats} />
          <h3 className="kicker mt-6">Buscas que mais trouxeram esta matéria</h3>
          {stats.queries.length === 0 ? (
            <p className="desk-note">
              O Google não informou os termos. Buscas raras ficam ocultas para
              proteger quem pesquisou.
            </p>
          ) : (
            <div className="desk-table desk-table-stack mt-3">
              <table>
                <thead>
                  <tr>
                    <th>Busca</th>
                    <th>Cliques</th>
                    <th>Impressões</th>
                    <th>Posição</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.queries.map((item) => (
                    <tr key={item.query}>
                      <td className="desk-strong">{item.query}</td>
                      <td data-label="Cliques">{formatCount(item.clicks)}</td>
                      <td data-label="Impressões">{formatCount(item.impressions)}</td>
                      <td data-label="Posição">{formatPosition(item.position)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="desk-note">
            Fonte: Google Search Console, pesquisa na web. Quanto menor a posição,
            mais perto do topo. A variação compara com os {SEARCH_WINDOW_DAYS} dias anteriores.
          </p>
        </>
      )}
    </section>
  );
}
