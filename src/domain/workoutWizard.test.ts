import { describe, expect, it } from 'vitest';
import { countLabel, dayLabel, initialStepFor, moveByOffset, newExerciseItem, nextDayCode, prescriptionLine } from './workoutWizard';
import type { WorkoutDay, WorkoutPlan } from '../types/domain';

const day = (code: string, n = 0, alt?: string): WorkoutDay => ({
  id: `d-${code}`, code, name: `Treino ${code}`, weekdayHint: '', sortOrder: 0, alternativeForCode: alt,
  exercises: Array.from({ length: n }, (_, i) => ({ ...newExerciseItem(`ex-${i}`, i), id: `w-${i}` })),
});
const plan = (days: WorkoutDay[]): WorkoutPlan => ({ id: '', trainerId: 't', studentId: 's', title: 'x', objective: '', active: true, startsAt: '2026-12-19', days });

describe('workoutWizard', () => {
  it('novo exercício nasce com 3 x 10-12, 60 s e 0 kg', () => {
    expect(newExerciseItem('ex', 2)).toMatchObject({ exerciseId: 'ex', sortOrder: 2, sets: 3, reps: '10-12', restSeconds: 60, loadKg: 0, notes: '' });
  });
  it('ficha vazia abre em Exercícios; com conteúdo abre na Revisão (edição)', () => {
    expect(initialStepFor(plan([day('A')]))).toBe('exercicios');
    expect(initialStepFor(plan([day('A'), day('B', 1)]))).toBe('revisao');
  });
  it('próxima divisão pula códigos usados', () => {
    expect(nextDayCode([day('A'), day('C')])).toBe('B');
  });
  it('rótulos e linha de prescrição compactos (carga 0 omitida, vírgula decimal)', () => {
    expect(dayLabel(day('A'))).toBe('Treino A');
    expect(dayLabel(day('A-alt', 0, 'A'))).toBe('Alternativo A');
    expect(countLabel(1)).toBe('1 exercício');
    expect(countLabel(2)).toBe('2 exercícios');
    expect(prescriptionLine({ sets: 4, reps: '8-10', loadKg: 42.5, restSeconds: 90 })).toBe('4 × 8-10 · 42,5 kg · 90 s');
    expect(prescriptionLine({ sets: 3, reps: '12', loadKg: 0, restSeconds: 60 })).toBe('3 × 12 · 60 s');
  });
  it('mover uma posição mantém sortOrder e ignora limites', () => {
    const list = day('A', 3).exercises;
    const moved = moveByOffset(list, 'w-2', -1);
    expect(moved.map(i => i.id)).toEqual(['w-0', 'w-2', 'w-1']);
    expect(moved.map(i => i.sortOrder)).toEqual([0, 1, 2]);
    expect(moveByOffset(list, 'w-0', -1)).toBe(list);
  });
});
