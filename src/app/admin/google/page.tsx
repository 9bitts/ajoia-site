import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PositionTrend, SearchFigures, searchPeriod } from "@/components/admin/SearchFigures";
import { SearchSyncButton } from "@/components/admin/SearchSyncButton";
import { formatDateTimeLong } from "@/lib/format";
import { loadSearchOverview } from "@/lib/search-desk";
import {
  ctr,
  DROP_MIN_IMPRESSIONS,
  DROP_MIN_POSITIONS,
  formatCount,
  formatCtr,
  formatPosition,
  hasLowClicks,
  isDropping,
  LOW_CLICK_MAX_CTR,
  LOW_CLICK_MIN_IMPRESSIONS,
  positionGain,
  SEARCH_WINDOW_DAYS,
  sumSearch,
} from "@/lib/search-metrics";

export const dynamic = "force-dynamic";

const LIMIT = 50;

const views = [
  { id: "", label: "Mais clicadas" },
  { id: "poucos-cliques", label: "Muita exibição, pouco clique" },
  { id: "queda", label: "Posição em queda" },
] as const;

type Props = { searchParams: Promise<{ ver?: string }> };

function Setup({ open }: { open: boolean }) {
  return (
    <details className="desk-card desk-setup" open={open}>
      <summary className="kicker">Como ligar o Google Search Console</summary>
      <ol>
        <li>
          Entre no{" "}
          <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">
            Google Search Console
          </a>{" "}
          e confirme que a propriedade <strong>ajoiabrasil.com.br</strong> existe e está verificada.
        </li>
        <li>
          No{" "}
          <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">
            Google Cloud
          </a>
          , crie um projeto gratuito e ative a{" "}
          <a
            href="https://console.cloud.google.com/apis/library/searchconsole.googleapis.com"
            target="_blank"
            rel="noreferrer"
          >
            Google Search Console API
          </a>
          .
        </li>
        <li>
          Em IAM e administrador → Contas de serviço, crie uma conta. Ela não precisa de
          nenhum papel no projeto. Na aba Chaves, gere uma chave JSON.
        </li>
        <li>
          No Search Console, abra Configurações → Usuários e permissões e adicione o
          e-mail da conta de serviço (termina em <code>iam.gserviceaccount.com</code>) com
          permissão restrita.
        </li>
        <li>
          Nas variáveis do servidor, crie <code>GOOGLE_SEARCH_CONSOLE_CREDENTIALS</code> e
          cole o conteúdo inteiro do JSON. Depois do novo deploy, apague o arquivo baixado.
        </li>
        <li>Volte a esta página e clique em “Testar e buscar números”.</li>
      </ol>
      <p className="desk-note">
        O acesso é só de leitura e não tem custo. A chave fica no servidor e nunca
        aparece no navegador.
      </p>
    </details>
  );
}

export default async function GoogleDeskPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user) return null;
  if (session.user.role !== "ADMIN") redirect("/admin");

  const { ver } = await searchParams;
  const view = views.find((item) => item.id === ver)?.id ?? "";
  const { sync, rows } = await loadSearchOverview();

  const lowClicks = rows.filter(hasLowClicks).sort((a, b) => b.impressions - a.impressions);
  const dropping = rows
    .filter(isDropping)
    .sort((a, b) => (positionGain(a) ?? 0) - (positionGain(b) ?? 0));
  const groups = { "": rows, "poucos-cliques": lowClicks, queda: dropping };
  const visible = groups[view];

  const hints = {
    "": `Matérias publicadas com números no Google, das mais clicadas para as menos clicadas.`,
    "poucos-cliques": `Pelo menos ${LOW_CLICK_MIN_IMPRESSIONS} impressões e taxa de clique abaixo de ${formatCtr(LOW_CLICK_MAX_CTR)}. Vale revisar o título e a descrição no Google.`,
    queda: `Caíram ${DROP_MIN_POSITIONS} posições ou mais em relação aos ${SEARCH_WINDOW_DAYS} dias anteriores, com pelo menos ${DROP_MIN_IMPRESSIONS} impressões em cada período.`,
  };

  return (
    <div>
      <header className="desk-page">
        <div>
          <p className="kicker">Redação</p>
          <h1 className="desk-title">Google</h1>
          <p className="desk-lede">
            Como as matérias aparecem na pesquisa do Google nos últimos {SEARCH_WINDOW_DAYS} dias.
          </p>
        </div>
        {sync.configured && <SearchSyncButton first={!sync.syncedAt} />}
      </header>

      <div className="desk-board mt-8">
        {sync.error && (
          <p role="alert" className="desk-card desk-note is-bad !mt-0">
            {sync.error}
            {sync.syncedAt ? " Os números abaixo são da última coleta que deu certo." : ""}
          </p>
        )}

        {sync.configured && (
          <p className="desk-note !mt-0">
            {sync.syncedAt
              ? `Período de ${searchPeriod(sync)}. Atualizado em ${formatDateTimeLong(sync.syncedAt.toISOString())}. A coleta se repete sozinha uma vez por dia.`
              : "Credencial recebida. Falta a primeira coleta."}
            {sync.account ? ` Conta: ${sync.account}.` : ""}
            {sync.property ? ` Propriedade: ${sync.property}.` : ""}
          </p>
        )}

        {rows.length > 0 && (
          <>
            <section className="desk-card" aria-label="Totais do período">
              <h2 className="kicker">
                {rows.length === 1 ? "1 matéria" : `${formatCount(rows.length)} matérias`} no Google
              </h2>
              <SearchFigures numbers={sumSearch(rows)} />
            </section>

            <section>
              <nav className="desk-filters" aria-label="Recortes">
                {views.map((item) => (
                  <Link
                    key={item.id || "todas"}
                    href={item.id ? `/admin/google?ver=${item.id}` : "/admin/google"}
                    className={view === item.id ? "desk-filter is-active" : "desk-filter"}
                    aria-current={view === item.id ? "page" : undefined}
                    scroll={false}
                  >
                    {item.label} ({formatCount(groups[item.id].length)})
                  </Link>
                ))}
              </nav>
              <p className="desk-note mb-4">{hints[view]}</p>
              {visible.length === 0 ? (
                <p className="desk-empty">Nenhuma matéria neste recorte.</p>
              ) : (
                <div className="desk-table desk-table-stack">
                  <table>
                    <thead>
                      <tr>
                        <th>Matéria</th>
                        <th>Cliques</th>
                        <th>Impressões</th>
                        <th>Taxa</th>
                        <th>Posição</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.slice(0, LIMIT).map((row) => (
                        <tr key={row.articleId}>
                          <td>
                            <Link href={`/admin/artigos/${row.articleId}#google`}>
                              {row.article.title}
                            </Link>
                            <span className="desk-sub">{row.article.author.name}</span>
                          </td>
                          <td data-label="Cliques">{formatCount(row.clicks)}</td>
                          <td data-label="Impressões">{formatCount(row.impressions)}</td>
                          <td data-label="Taxa">{formatCtr(ctr(row))}</td>
                          <td data-label="Posição">
                            {formatPosition(row.position)} <PositionTrend stats={row} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {visible.length > LIMIT && (
                <p className="desk-note">
                  Mostrando as {LIMIT} primeiras de {formatCount(visible.length)}. A posição de
                  cada matéria também aparece em{" "}
                  <Link href="/admin/materias?status=PUBLISHED" className="desk-inline">
                    Matérias
                  </Link>
                  .
                </p>
              )}
            </section>
          </>
        )}

        {sync.syncedAt && rows.length === 0 && (
          <p className="desk-empty">
            O Search Console está ligado, mas nenhuma matéria publicada teve números nesse período.
          </p>
        )}

        <Setup open={!sync.configured || Boolean(sync.error)} />
      </div>
    </div>
  );
}
