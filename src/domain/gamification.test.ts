import { describe, expect, it } from 'vitest';
import { computeGamificationSummary } from './gamification';
import type { WorkoutCheckin } from '../types/domain';

function mkCheckin(date: string, loadKg: number, idx: number): WorkoutCheckin {
  return {
    id: `c-${idx}`,
    studentId: 's1',
    workoutDayId: 'd1',
    workoutExerciseId: 'w1',
    exerciseId: 'ex1',
    performedDate: date,
    completed: true,
    actualLoadKg: loadKg,
    actualReps: '4x10',
    setsCompleted: 4,
    createdAt: `${date}T10:00:00Z`,
  };
}

describe('Motor de Gamificação (Sequência e Medalhas)', () => {
  it('calcula sequência ativa respeitando descanso de até 1 dia entre treinos e desbloqueia medalhas', () => {
    const checkins = [
      mkCheckin('2026-12-03', 80, 1),
      mkCheckin('2026-12-05', 90, 2),
      mkCheckin('2026-12-07', 100, 3),
      mkCheckin('2026-12-09', 110, 4),
    ];

    const summary = computeGamificationSummary({
      checkins,
      referenceDateIso: '2026-12-09',
    });

    expect(summary.totalWorkoutDays).toBe(4);
    expect(summary.currentStreakDays).toBe(4);
    expect(summary.bestStreakDays).toBe(4);
    expect(summary.loadPrCount).toBe(3);
    expect(summary.totalVolumeKg).toBe(15200);

    const unlockedIds = summary.badges.filter((b) => b.unlocked).map((b) => b.id);
    expect(unlockedIds).toContain('first-workout');
    expect(unlockedIds).toContain('streak-3');
    expect(unlockedIds).toContain('first-pr');
    expect(unlockedIds).toContain('volume-10k');
  });

  it('zera sequência atual quando o aluno fica mais de 2 dias sem treinar, preservando melhor sequência', () => {
    const checkins = [
      mkCheckin('2026-11-01', 60, 1),
      mkCheckin('2026-11-02', 65, 2),
      mkCheckin('2026-11-03', 70, 3),
    ];

    const summary = computeGamificationSummary({
      checkins,
      referenceDateIso: '2026-12-09',
    });

    expect(summary.currentStreakDays).toBe(0);
    expect(summary.bestStreakDays).toBe(3);
  });
});
