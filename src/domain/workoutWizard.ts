/** Pure helpers for the guided workout wizard (aluno → exercícios → revisão). */
import type { WorkoutDay, WorkoutExerciseItem, WorkoutPlan } from '../types/domain';

export type WizardStep = 'aluno' | 'exercicios' | 'revisao';
export const WIZARD_STEPS: { key: WizardStep; label: string }[] = [
  { key: 'aluno', label: 'Aluno' },
  { key: 'exercicios', label: 'Exercícios' },
  { key: 'revisao', label: 'Revisão' },
];

/** Default prescription of a newly picked exercise: 3 x 10-12, 60 s, 0 kg. */
export function newExerciseItem(exerciseId: string, sortOrder: number): WorkoutExerciseItem {
  return {
    id: `wex-${crypto.randomUUID()}`, exerciseId, sortOrder,
    sets: 3, reps: '10-12', loadKg: 0, restSeconds: 60, notes: '',
  };
}

/** First step a plan should open on: existing content goes to the review. */
export function initialStepFor(plan: WorkoutPlan): WizardStep {
  return plan.days.some(day => day.exercises.length > 0) ? 'revisao' : 'exercicios';
}

export function nextDayCode(days: WorkoutDay[]): string {
  const codes = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  return codes.find(code => !days.some(day => day.code === code)) ?? String(days.length + 1);
}

export function dayLabel(day: WorkoutDay): string {
  return day.alternativeForCode ? `Alternativo ${day.alternativeForCode}` : `Treino ${day.code}`;
}

export function formatLoad(kg: number): string {
  return String(kg).replace('.', ',');
}

/** Compact one-line prescription: "4 × 8-10 · 40 kg · 90 s". Zero load is omitted. */
export function prescriptionLine(item: Pick<WorkoutExerciseItem, 'sets' | 'reps' | 'loadKg' | 'restSeconds'>): string {
  const parts = [`${item.sets} × ${item.reps}`];
  if (item.loadKg > 0) parts.push(`${formatLoad(item.loadKg)} kg`);
  parts.push(`${item.restSeconds} s`);
  return parts.join(' · ');
}

export function countLabel(n: number): string {
  return `${n} ${n === 1 ? 'exercício' : 'exercícios'}`;
}

/** Moves an item one position up (-1) or down (+1), keeping sortOrder in sync. */
export function moveByOffset<T extends { id: string; sortOrder: number }>(list: T[], id: string, offset: -1 | 1): T[] {
  const from = list.findIndex(item => item.id === id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next.map((item, index) => ({ ...item, sortOrder: index }));
}
