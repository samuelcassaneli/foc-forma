import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Exercise, WorkoutCheckin } from '../../types/domain';
import { loadProgress } from '../../domain/trainingProgress';
import { Card, Field, SelectInput, formatDatePtBr } from '../ui';

export function LoadProgressChart({ checkins, exercises }: { checkins: WorkoutCheckin[]; exercises: Exercise[] }) {
  const ids = [...new Set(checkins.filter((c) => c.completed).map((c) => c.exerciseId))];
  const [selected, setSelected] = useState('');
  const id = ids.includes(selected) ? selected : ids[0] ?? '';
  const points = loadProgress(checkins, id);
  return <Card as="section" className="space-y-4 p-4 sm:p-5" aria-label="Evolução de cargas">
    <h2 className="text-base font-bold text-ink">Evolução de cargas</h2>
    {!ids.length ? <p className="text-sm text-ink-secondary">As cargas aparecem após o primeiro exercício concluído.</p> : <>
      <Field label="Exercício" htmlFor="progress-exercise"><SelectInput id="progress-exercise" value={id} onChange={(e) => setSelected(e.target.value)}>
        {ids.map((key) => <option key={key} value={key}>{exercises.find((e) => e.id === key)?.namePt ?? 'Exercício registrado'}</option>)}
      </SelectInput></Field>
      <p className="text-sm text-ink-secondary">Maior carga executada por dia · kg</p>
      <div className="h-56" role="img" aria-label={`${points.length} registros de carga; última: ${points.at(-1)?.kg ?? 0} kg`}>
        <ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{ top: 8, right: 16, left: -20, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="date" tickFormatter={(value: string) => formatDatePtBr(value).slice(0, 5)} tick={{ fontSize: 11, fill: 'var(--color-ink-muted)' }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tick={{ fontSize: 11, fill: 'var(--color-ink-muted)' }} axisLine={false} tickLine={false} />
          <Tooltip labelFormatter={(value) => formatDatePtBr(String(value))} formatter={(value) => [`${value} kg`, 'Carga']} />
          <Line dataKey="kg" name="Carga" stroke="var(--color-brand-ink)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        </LineChart></ResponsiveContainer>
      </div>
      <details className="text-sm"><summary className="min-h-11 cursor-pointer py-3 font-medium text-brand-ink">Ver registros</summary><ul className="space-y-2">{points.map((point) => <li key={point.date} className="flex justify-between"><span>{formatDatePtBr(point.date)}</span><strong>{point.kg} kg</strong></li>)}</ul></details>
    </>}
  </Card>;
}
