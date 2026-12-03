import Link from "next/link";
import { ageLabel, waitedTooLong, type Newsroom } from "@/lib/desk";
import { formatDateTimeLong, formatDate, saoPauloDay } from "@/lib/format";

function when(date: Date | null) {
  if (!date) return "sem data";
  return formatDateTimeLong(date.toISOString());
}

function day(date: Date) {
  return formatDate(saoPauloDay(date.toISOString()));
}

export function NewsroomDesk({ desk }: { desk: Newsroom }) {
  const { now } = desk;
  const headline = desk.principal;
  const strip = desk.featured;

  return (
    <div className="desk-board">
      <section className="desk-card">
        <h2 className="kicker">Manchete</h2>
        {headline ? (
          <>
            <p className="desk-board-title">
              <Link href={`/admin/artigos/${headline.id}`}>{headline.title}</Link>
            </p>
            <p className="desk-note">
              {headline.author.name}
              {headline.publishedAt ? ` · ${when(headline.publishedAt)}` : ""}
              {headline.breaking ? " · urgência" : ""}
            </p>
            <p className="desk-note">
              O editor troca a manchete nesta matéria, no campo de capa.
            </p>
          </>
        ) : (
          <p className="desk-note">
            Nenhuma manchete marcada. A capa usa a última publicação até alguém
            marcar a notícia maior.
          </p>
        )}
        {strip && strip.id !== headline?.id ? (
          <p className="desk-note">
            Faixa do topo:{" "}
            <Link href={`/admin/artigos/${strip.id}`}>{strip.title}</Link>
          </p>
        ) : strip ? (
          <p className="desk-note">Esta manchete também está na faixa do topo.</p>
        ) : (
          <p className="desk-note">A faixa do topo está sem matéria.</p>
        )}
      </section>

      <section className="desk-queue">
        <h2 className="kicker">
          {desk.pendingCount === 0
            ? "Fila limpa"
            : `${desk.pendingCount} para avaliar`}
        </h2>
        {desk.pending.length === 0 ? (
          <p className="desk-note">Nada esperando avaliação.</p>
        ) : (
          <div className="desk-table desk-table-stack">
            <table>
              <thead>
                <tr>
                  <th>Matéria</th>
                  <th>Colunista</th>
                  <th>Na fila</th>
                </tr>
              </thead>
              <tbody>
                {desk.pending.map((article) => {
                  const late = waitedTooLong(article.updatedAt, now);
                  return (
                    <tr key={article.id} className={late ? "is-late" : undefined}>
                      <td>
                        <Link href={`/admin/artigos/${article.id}`}>{article.title}</Link>
                      </td>
                      <td data-label="Colunista">
                        <Link href={`/admin/colunistas/${article.author.slug}`}>
                          {article.author.name}
                        </Link>
                      </td>
                      <td data-label="Na fila" className={late ? "desk-late" : undefined}>
                        {ageLabel(article.updatedAt, now)}
                        {late ? " · passou de um dia" : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {desk.pendingCount > desk.pending.length && (
          <Link href="/admin/pendencias?status=PENDING" className="desk-back">
            Ver todas as {desk.pendingCount} da fila
          </Link>
        )}
      </section>

      <section className="desk-card">
        <h2 className="kicker">Últimas doze horas</h2>
        {desk.recentCount === 0 ? (
          <p className="desk-note">Nenhuma matéria entrou no ar nesse período.</p>
        ) : desk.circulating.length === 0 ? (
          <p className="desk-note">
            O que saiu já foi para rede e para a edição por e-mail.
          </p>
        ) : (
          <div className="desk-table desk-table-stack">
            <table>
              <thead>
                <tr>
                  <th>Matéria</th>
                  <th>Colunista</th>
                  <th>Falta</th>
                  <th>Quando</th>
                </tr>
              </thead>
              <tbody>
                {desk.circulating.map((article) => (
                  <tr key={article.id}>
                    <td>
                      <Link href={`/admin/artigos/${article.id}`}>{article.title}</Link>
                      <a
                        href={`/artigo/${article.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="desk-quiet"
                      >
                        ver
                      </a>
                    </td>
                    <td data-label="Colunista">{article.authorName}</td>
                    <td data-label="Falta">
                      {article.missingSocial ? (
                        <span className="desk-badge" data-status="pending">
                          Sem rede
                        </span>
                      ) : null}{" "}
                      {article.missingEdition ? (
                        <span className="desk-badge" data-status="draft">
                          Fora da edição
                        </span>
                      ) : null}
                    </td>
                    <td data-label="Quando">{when(article.publishedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="desk-note">
          Rede sai da própria matéria. A edição sai em Newsletter.
        </p>
      </section>

      <section className="desk-card">
        <h2 className="kicker">Em silêncio</h2>
        {desk.quiet.length === 0 ? (
          <p className="desk-note">
            Todos os colunistas ativos publicaram nas últimas duas semanas.
          </p>
        ) : (
          <ul className="desk-quiet-list">
            {desk.quiet.map((user) => (
              <li key={user.id}>
                <Link href={`/admin/colunistas/${user.slug}`}>{user.name}</Link>
                <span>
                  {user.lastPublishedAt
                    ? `última em ${day(user.lastPublishedAt)}`
                    : "nunca publicou"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
