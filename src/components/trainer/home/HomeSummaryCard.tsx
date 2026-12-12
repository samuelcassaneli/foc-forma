import { AnimatedNumber } from '../../Motion';
import { CalendarDays } from 'lucide-react';
import { Card, ICON_STROKE, ProgressRing, WeekBars } from '../../ui';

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
  const weekTotal = week.reduce((acc, d) => acc + d.count, 0);
  return (
    <Card as="section" aria-label="Resumo do dia" className="p-5">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
        <div className="flex items-center gap-4">
          <ProgressRing value={trained} max={total} label="Alunos que treinaram hoje">
            <span className="text-3xl font-extrabold leading-none tabular-nums text-ink"><AnimatedNumber value={trained} /></span>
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
          <p className="text-xs font-semibold text-ink-secondary">Turma nos últimos 7 dias</p>
          <p className="mb-2 text-[11px] text-ink-muted">Alunos que treinaram por dia</p>
          {weekTotal === 0 ? (
            <div
              role="status"
              className="flex min-h-24 items-center gap-3 rounded-card border border-dashed border-border bg-surface-subtle px-4 py-3"
            >
              <CalendarDays className="h-5 w-5 shrink-0 text-ink-muted" strokeWidth={ICON_STROKE} aria-hidden="true" />
              <p className="text-sm text-ink-secondary">
                <span className="font-semibold text-ink">Ainda sem treinos nesta semana.</span> Os
                check-ins dos alunos aparecem aqui.
              </p>
            </div>
          ) : (
            <div className="rounded-card bg-surface-subtle px-3 pb-2 pt-3">
              <WeekBars
                label="Alunos que treinaram por dia na última semana"
                days={week.map((d) => ({
                  label: weekdayLetter(d.date),
                  value: d.count,
                  isToday: d.isToday,
                }))}
              />
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
