import { formatDate } from "@/lib/format";
import {
  ctr,
  formatCount,
  formatCtr,
  formatPosition,
  positionGain,
  type SearchNumbers,
  type SearchStats,
} from "@/lib/search-metrics";

export function searchPeriod(sync: { startDate: string; endDate: string }) {
  return `${formatDate(sync.startDate)} a ${formatDate(sync.endDate)}`;
}

export function PositionTrend({ stats }: { stats: SearchStats }) {
  const gain = positionGain(stats);
  if (gain === null) return <span className="desk-trend">sem comparação</span>;
  if (Math.abs(gain) < 0.1) return <span className="desk-trend">estável</span>;
  return (
    <span className="desk-trend" data-up={gain > 0 ? "true" : "false"}>
      {gain > 0 ? "subiu" : "caiu"} {formatPosition(Math.abs(gain))}
    </span>
  );
}

export function SearchFigures({
  numbers,
  trend,
}: {
  numbers: SearchNumbers;
  trend?: SearchStats;
}) {
  return (
    <dl className="desk-figures">
      <div>
        <dt className="desk-tally-label">Posição média</dt>
        <dd className="desk-tally-num">{formatPosition(numbers.position)}</dd>
        {trend && (
          <dd>
            <PositionTrend stats={trend} />
          </dd>
        )}
      </div>
      <div>
        <dt className="desk-tally-label">Cliques</dt>
        <dd className="desk-tally-num">{formatCount(numbers.clicks)}</dd>
      </div>
      <div>
        <dt className="desk-tally-label">Impressões</dt>
        <dd className="desk-tally-num">{formatCount(numbers.impressions)}</dd>
      </div>
      <div>
        <dt className="desk-tally-label">Taxa de clique</dt>
        <dd className="desk-tally-num">{formatCtr(ctr(numbers))}</dd>
      </div>
    </dl>
  );
}
