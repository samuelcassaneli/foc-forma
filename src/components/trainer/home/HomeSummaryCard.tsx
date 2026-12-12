import { Card, ProgressRing, WeekBars } from '../../ui';

const WEEKDAY = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function weekdayLetter(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Resumo do dia: anel (treinaram/total de ativos) + barras da semana da turma. */
export function HomeSummaryCard({
  trained,
  total,
  week,
}: {
  trained: number;
  total: number;
  week: Array<{ date: string; count: number; isToday: boolean }>;
}) {
  return (
    <Card as="section" aria-label="Resumo do dia" className="p-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
        <div className="flex items-center gap-4">
          <ProgressRing value={trained} max={total} label="Alunos que treinaram hoje">
            <span className="text-3xl font-extrabold leading-none tabular-nums text-ink">{trained}</span>
            <span className="mt-0.5 text-[11px] font-medium text-ink-muted tabular-nums">de {total}</span>
          </ProgressRing>
          <div>
            <p className="text-sm font-bold text-ink">Treinaram hoje</p>
            <p className="text-xs text-ink-secondary">
              {total === 0
                ? 'Sem alunos ativos'
                : total - trained === 0
                  ? 'Todos treinaram hoje'
                  : `${total - trained} ainda não ${total - trained === 1 ? 'treinou' : 'treinaram'}`}
            </p>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="mb-2 text-xs font-semibold text-ink-secondary">Turma nos últimos 7 dias</p>
          <WeekBars
            label="Alunos que treinaram por dia na última semana"
            days={week.map((d) => ({
              label: weekdayLetter(d.date),
              value: d.count,
              isToday: d.isToday,
            }))}
          />
        </div>
      </div>
    </Card>
  );
}
