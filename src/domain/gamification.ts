import { computeExerciseProgress, parseSetsReps } from './checkinStats';
import type { PhysicalAssessment, WorkoutCheckin } from '../types/domain';
import { todayIsoLocal } from '../lib/dates';

export type BadgeIconKey =
  | 'flag'
  | 'flame'
  | 'calendar'
  | 'trophy'
  | 'trending'
  | 'award'
  | 'weight'
  | 'clipboard';

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  icon: BadgeIconKey;
  unlocked: boolean;
  progress: number;
  target: number;
  unit: string;
}

export interface GamificationSummary {
  totalWorkoutDays: number;
  currentStreakDays: number;
  bestStreakDays: number;
  last30DaysSessions: number;
  totalVolumeKg: number;
  loadPrCount: number;
  unlockedCount: number;
  totalBadges: number;
  badges: AchievementBadge[];
}

function diffCalendarDays(isoA: string, isoB: string): number {
  const a = new Date(`${isoA.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${isoB.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

/**
 * Calcula sequência de treinos (permite 1 dia de descanso entre sessões para manter ritmo realista de musculação)
 * e desbloqueia medalhas baseadas nos check-ins e avaliações reais do aluno.
 */
export function computeGamificationSummary(params: {
  checkins: WorkoutCheckin[];
  assessments?: PhysicalAssessment[];
  referenceDateIso?: string;
}): GamificationSummary {
  const { checkins, assessments = [] } = params;
  const todayIso = params.referenceDateIso ?? todayIsoLocal();

  const completed = checkins.filter((c) => c.completed);
  const uniqueDates = Array.from(new Set(completed.map((c) => c.performedDate.slice(0, 10)))).sort();

  // Melhor sequência (intervalo <= 2 dias entre sessões conta como sequência ativa de treino)
  let bestStreak = 0;
  let running = 0;
  for (let i = 0; i < uniqueDates.length; i++) {
    if (i === 0) {
      running = 1;
    } else {
      const gap = diffCalendarDays(uniqueDates[i - 1], uniqueDates[i]);
      running = gap <= 2 ? running + 1 : 1;
    }
    if (running > bestStreak) bestStreak = running;
  }

  // Sequência atual (ativa se o último treino foi hoje, ontem ou anteontem)
  let currentStreak = 0;
  if (uniqueDates.length > 0) {
    const lastDate = uniqueDates[uniqueDates.length - 1];
    const gapToToday = diffCalendarDays(lastDate, todayIso);
    if (gapToToday <= 2) {
      currentStreak = 1;
      for (let i = uniqueDates.length - 2; i >= 0; i--) {
        const gap = diffCalendarDays(uniqueDates[i], uniqueDates[i + 1]);
        if (gap <= 2) {
          currentStreak += 1;
        } else {
          break;
        }
      }
    }
  }

  // Sessões nos últimos 30 dias
  const last30DaysSessions = uniqueDates.filter(
    (d) => diffCalendarDays(d, todayIso) >= 0 && diffCalendarDays(d, todayIso) <= 30
  ).length;

  // Volume total acumulado e recordes de carga
  let totalVolumeKg = 0;
  let loadPrCount = 0;

  for (const c of completed) {
    const parsed = parseSetsReps(c.actualReps);
    const sets = c.setsCompleted ?? parsed.sets;
    totalVolumeKg += Math.round(sets * parsed.repsNumeric * c.actualLoadKg);

    const delta = computeExerciseProgress(completed, c.exerciseId, c.performedDate, c.actualLoadKg);
    if (delta.deltaKg !== null && delta.deltaKg > 0) {
      loadPrCount += 1;
    }
  }

  const totalWorkoutDays = uniqueDates.length;

  const badges: AchievementBadge[] = [
    {
      id: 'first-workout',
      title: 'Primeiro Treino',
      description: 'Concluiu o primeiro check-in registrado na academia.',
      icon: 'flag',
      unlocked: totalWorkoutDays >= 1,
      progress: Math.min(totalWorkoutDays, 1),
      target: 1,
      unit: 'treino',
    },
    {
      id: 'streak-3',
      title: 'Sequência de 3',
      description: 'Manteve 3 treinos seguidos sem quebrar o ritmo.',
      icon: 'flame',
      unlocked: bestStreak >= 3,
      progress: Math.min(bestStreak, 3),
      target: 3,
      unit: 'seguidos',
    },
    {
      id: 'streak-6',
      title: 'Ritmo Constante',
      description: 'Alcançou 6 treinos consecutivos na rotina.',
      icon: 'calendar',
      unlocked: bestStreak >= 6,
      progress: Math.min(bestStreak, 6),
      target: 6,
      unit: 'seguidos',
    },
    {
      id: 'sessions-10',
      title: '10 Treinos Concluídos',
      description: 'Completou 10 dias de treino registrados no FOC Forma.',
      icon: 'trophy',
      unlocked: totalWorkoutDays >= 10,
      progress: Math.min(totalWorkoutDays, 10),
      target: 10,
      unit: 'treinos',
    },
    {
      id: 'first-pr',
      title: 'Força Crescente',
      description: 'Superou a própria carga em pelo menos 1 exercício.',
      icon: 'trending',
      unlocked: loadPrCount >= 1,
      progress: Math.min(loadPrCount, 1),
      target: 1,
      unit: 'evolução',
    },
    {
      id: 'overload-5',
      title: 'Sobrecarga Progressiva',
      description: 'Acumulou 5 evoluções de carga registradas.',
      icon: 'award',
      unlocked: loadPrCount >= 5,
      progress: Math.min(loadPrCount, 5),
      target: 5,
      unit: 'evoluções',
    },
    {
      id: 'volume-10k',
      title: '10 Toneladas Movidas',
      description: 'Ultrapassou 10.000 kg de volume total acumulado.',
      icon: 'weight',
      unlocked: totalVolumeKg >= 10000,
      progress: Math.min(totalVolumeKg, 10000),
      target: 10000,
      unit: 'kg',
    },
    {
      id: 'assessment-done',
      title: 'Avaliação em Dia',
      description: 'Possui avaliação física registrada para guiar a evolução.',
      icon: 'clipboard',
      unlocked: assessments.length >= 1,
      progress: Math.min(assessments.length, 1),
      target: 1,
      unit: 'avaliação',
    },
  ];

  return {
    totalWorkoutDays,
    currentStreakDays: currentStreak,
    bestStreakDays: bestStreak,
    last30DaysSessions,
    totalVolumeKg,
    loadPrCount,
    unlockedCount: badges.filter((b) => b.unlocked).length,
    totalBadges: badges.length,
    badges,
  };
}
