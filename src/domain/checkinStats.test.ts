import { describe, expect, it } from 'vitest';
import {
  buildDailyCheckinFeed,
  computeExerciseProgress,
  parseSetsReps,
} from './checkinStats';
import type { Exercise, Student, WorkoutCheckin, WorkoutPlan } from '../types/domain';

describe('Estatísticas de Check-in e Evolução Diária', () => {
  it('interpreta séries e repetições de strings variadas', () => {
    expect(parseSetsReps('4x12')).toEqual({ sets: 4, repsNumeric: 12 });
    expect(parseSetsReps('3x10-12')).toEqual({ sets: 3, repsNumeric: 10 });
    expect(parseSetsReps('30s')).toEqual({ sets: 1, repsNumeric: 30 });
  });

  it('calcula evolução de carga comparando com o check-in anterior do mesmo exercício', () => {
    const history: WorkoutCheckin[] = [
      {
        id: 'c1',
        studentId: 's1',
        workoutDayId: 'd1',
        workoutExerciseId: 'w1',
        exerciseId: 'ex1',
        performedDate: '2026-12-01',
        completed: true,
        actualLoadKg: 100,
        actualReps: '4x10',
        createdAt: '2026-12-01T10:00:00Z',
      },
      {
        id: 'c2',
        studentId: 's1',
        workoutDayId: 'd1',
        workoutExerciseId: 'w1',
        exerciseId: 'ex1',
        performedDate: '2026-12-09',
        completed: true,
        actualLoadKg: 110,
        actualReps: '4x10',
        createdAt: '2026-12-09T10:00:00Z',
      },
    ];

    const delta = computeExerciseProgress(history, 'ex1', '2026-12-09', 110);
    expect(delta).toEqual({
      previousLoadKg: 100,
      deltaKg: 10,
      deltaPercent: 10,
    });
  });

  it('agrupa check-ins por dia e destaca evolução de carga para o personal', () => {
    const students: Student[] = [
      {
        id: 's1',
        trainerId: 't1',
        fullName: 'Carlos Silva',
        email: 'carlos@exemplo.com',
        phone: '(11) 99999-0000',
        birthDate: '1992-01-01',
        sex: 'M',
        status: 'ativo',
        planName: 'Presencial',
        frequencyPerWeek: 3,
        goal: 'Força',
        nextAssessmentDue: '2027-01-01',
        lgpdHealthConsent: true,
        lgpdPhotoConsent: false,
        createdAt: '2026-11-01T00:00:00Z',
      },
    ];

    const exercises: Exercise[] = [
      {
        id: 'ex1',
        namePt: 'Leg Press 45 Graus',
        muscleGroup: 'Pernas',
        secondaryMuscles: [],
        equipment: 'Leg Press',
        mediaType: 'gif',
        isCustomUpload: false,
        stepsPt: [],
        commonMistakesPt: [],
        animationPattern: 'squat',
      },
    ];

    const plans: WorkoutPlan[] = [
      {
        id: 'p1',
        trainerId: 't1',
        studentId: 's1',
        title: 'Ciclo 1',
        objective: 'Força',
        active: true,
        startsAt: '2026-11-01',
        days: [
          {
            id: 'd1',
            code: 'A',
            name: 'Inferiores',
            weekdayHint: 'Segunda',
            sortOrder: 0,
            exercises: [],
          },
        ],
      },
    ];

    const checkins: WorkoutCheckin[] = [
      {
        id: 'c1',
        studentId: 's1',
        workoutDayId: 'd1',
        workoutExerciseId: 'w1',
        exerciseId: 'ex1',
        performedDate: '2026-12-02',
        completed: true,
        actualLoadKg: 120,
        actualReps: '4x10',
        createdAt: '2026-12-02T10:00:00Z',
      },
      {
        id: 'c2',
        studentId: 's1',
        workoutDayId: 'd1',
        workoutExerciseId: 'w1',
        exerciseId: 'ex1',
        performedDate: '2026-12-09',
        completed: true,
        actualLoadKg: 130,
        actualReps: '4x10',
        rpe: 8,
        studentNote: 'Execução firme',
        createdAt: '2026-12-09T10:00:00Z',
      },
    ];

    const feed = buildDailyCheckinFeed({ checkins, students, plans, exercises });
    expect(feed).toHaveLength(2);
    expect(feed[0].performedDate).toBe('2026-12-09');
    expect(feed[0].workoutLabel).toBe('Treino A — Inferiores');
    expect(feed[0].totalSets).toBe(4);
    expect(feed[0].totalVolumeKg).toBe(5200);
    expect(feed[0].highlights[0]).toEqual({
      exerciseName: 'Leg Press 45 Graus',
      loadKg: 130,
      deltaKg: 10,
    });
  });
});
