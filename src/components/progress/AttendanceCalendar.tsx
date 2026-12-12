import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { trainedDates } from '../../domain/trainingProgress';
import { currentMonthIsoLocal, todayIsoLocal } from '../../lib/dates';
import type { WorkoutCheckin } from '../../types/domain';
import { Card, IconButton } from '../ui';

export function AttendanceCalendar({ checkins }: { checkins: WorkoutCheckin[] }) {
  const [month, setMonth] = useState(currentMonthIsoLocal);
  const [year, number] = month.split('-').map(Number);
  const date = new Date(year, number - 1, 1);
  const offset = (date.getDay() + 6) % 7;
  const count = new Date(year, number, 0).getDate();
  const trained = trainedDates(checkins, month);
  const move = (delta: number) => {
    const next = new Date(year, number - 1 + delta, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };
  return <Card as="section" className="p-4 sm:p-5" aria-label="Frequência mensal">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-base font-bold text-ink">Frequência</h2>
      <div className="flex items-center gap-1">
        <IconButton label="Mês anterior" icon={ChevronLeft} onClick={() => move(-1)} />
        <p className="min-w-28 text-center text-sm font-medium first-letter:uppercase">{date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</p>
        <IconButton label="Próximo mês" icon={ChevronRight} disabled={month >= currentMonthIsoLocal()} onClick={() => move(1)} />
      </div>
    </div>
    <p className="mt-2 text-sm text-ink-secondary" aria-live="polite">Treinou <strong className="text-ink">{trained.size} {trained.size === 1 ? 'dia' : 'dias'}</strong> {month === currentMonthIsoLocal() ? 'este mês' : 'neste mês'}.</p>
    <div className="mt-4 grid grid-cols-7 gap-1 text-center text-sm">
      {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((day) => <span key={day} className="py-2 text-xs text-ink-muted">{day}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={`blank-${i}`} />)}
      {Array.from({ length: count }, (_, i) => {
        const iso = `${month}-${String(i + 1).padStart(2, '0')}`, done = trained.has(iso);
        return <span key={iso} aria-label={`${i + 1}: ${iso > todayIsoLocal() ? 'dia futuro' : done ? 'treinou' : 'sem treino registrado'}`} aria-current={iso === todayIsoLocal() ? 'date' : undefined}
          className={`flex min-h-10 items-center justify-center rounded-control tabular-nums ${iso > todayIsoLocal() ? 'text-ink-faint border border-dashed border-line' : done ? 'bg-success-soft font-bold text-success' : 'bg-surface-subtle text-ink-secondary'} ${iso === todayIsoLocal() ? 'ring-1 ring-inset ring-brand-ink' : ''}`}>{i + 1}{done && <span className="sr-only"> — treinou</span>}</span>;
      })}
    </div>
    <p className="mt-3 text-xs text-ink-muted">Dias destacados têm pelo menos um exercício concluído.</p>
  </Card>;
}
