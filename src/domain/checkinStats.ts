import type { Exercise, Student, WorkoutCheckin, WorkoutPlan } from '../types/domain';

export interface ParsedPrescription {
  sets: number;
  repsNumeric: number;
}

export function parseSetsReps(actualReps: string): ParsedPrescription {
  const clean = (actualReps || '').trim();
  const match = clean.match(/(\d+)\s*[x×]\s*(\d+)/i);
  if (match) {
    return {
      sets: Math.max(1, Number(match[1])),
      repsNumeric: Math.max(1, Number(match[2])),
    };
  }
  const firstNum = clean.match(/(\d+)/);
  return {
    sets: 1,
    repsNumeric: firstNum ? Math.max(1, Number(firstNum[1])) : 10,
  };
}

export interface ExerciseProgressDelta {
  previousLoadKg: number | null;
  deltaKg: number | null;
  deltaPercent: number | null;
}

/**
 * Calcula a evolução de carga de um exercício em uma data específica
 * comparando com o check-in concluído imediatamente anterior do mesmo aluno.
 */
export function computeExerciseProgress(
  allStudentCheckins: WorkoutCheckin[],
  exerciseId: string,
  currentDate: string,
  currentLoadKg: number
): ExerciseProgressDelta {
  const previous = allStudentCheckins
    .filter((c) => c.completed && c.exerciseId === exerciseId && c.performedDate < currentDate)
    .sort(
      (a, b) =>
        b.performedDate.localeCompare(a.performedDate) ||
        (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
    )[0];

  if (!previous) {
    return { previousLoadKg: null, deltaKg: null, deltaPercent: null };
  }

  const deltaKg = Math.round((currentLoadKg - previous.actualLoadKg) * 10) / 10;
  const deltaPercent =
    previous.actualLoadKg > 0 ? Math.round((deltaKg / previous.actualLoadKg) * 1000) / 10 : null;

  return {
    previousLoadKg: previous.actualLoadKg,
    deltaKg,
    deltaPercent,
  };
}

export interface ExerciseLoadHistorySummary {
  lastLoadKg: number | null;
  lastDate: string | null;
  bestLoadKg: number | null;
  bestDate: string | null;
  recentEntries: Array<{
    date: string;
    loadKg: number;
    reps: string;
    rpe?: number;
  }>;
}

/**
 * Retorna histórico recente de carga, última carga usada e recorde pessoal (PR)
 * de um exercício para orientar o aluno e o ajuste de prescrição do personal.
 */
export function getExerciseLoadHistory(
  studentCheckins: WorkoutCheckin[],
  exerciseId: string,
  limit = 5
): ExerciseLoadHistorySummary {
  const relevant = studentCheckins
    .filter((c) => c.completed && c.exerciseId === exerciseId)
    .sort(
      (a, b) =>
        b.performedDate.localeCompare(a.performedDate) ||
        (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
    );

  if (relevant.length === 0) {
    return {
      lastLoadKg: null,
      lastDate: null,
      bestLoadKg: null,
      bestDate: null,
      recentEntries: [],
    };
  }

  let best = relevant[0];
  for (const item of relevant) {
    if (item.actualLoadKg > best.actualLoadKg) {
      best = item;
    }
  }

  return {
    lastLoadKg: relevant[0].actualLoadKg,
    lastDate: relevant[0].performedDate,
    bestLoadKg: best.actualLoadKg,
    bestDate: best.performedDate,
    recentEntries: relevant.slice(0, limit).map((c) => ({
      date: c.performedDate,
      loadKg: c.actualLoadKg,
      reps: c.actualReps,
      rpe: c.rpe,
    })),
  };
}

export interface DailyWorkoutEntry {
  key: string;
  performedDate: string;
  studentId: string;
  studentName: string;
  workoutLabel: string;
  totalExercises: number;
  totalSets: number;
  totalVolumeKg: number;
  durationMinutes: number;
  highlights: Array<{
    exerciseName: string;
    loadKg: number;
    deltaKg: number;
  }>;
  items: Array<{
    id: string;
    exerciseName: string;
    actualReps: string;
    actualLoadKg: number;
    rpe?: number;
    studentNote?: string;
    progress: ExerciseProgressDelta;
  }>;
}

export function buildDailyCheckinFeed(params: {
  checkins: WorkoutCheckin[];
  students: Student[];
  plans: WorkoutPlan[];
  exercises: Exercise[];
}): DailyWorkoutEntry[] {
  const { checkins, students, plans, exercises } = params;
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const dayLabelMap = new Map<string, string>();

  for (const plan of plans) {
    for (const day of plan.days) {
      dayLabelMap.set(day.id, `Treino ${day.code} — ${day.name}`);
    }
  }

  const completed = checkins.filter((c) => c.completed);
  const byStudent = new Map<string, WorkoutCheckin[]>();
  for (const c of completed) {
    const arr = byStudent.get(c.studentId) ?? [];
    arr.push(c);
    byStudent.set(c.studentId, arr);
  }

  const grouped = new Map<string, WorkoutCheckin[]>();
  for (const c of completed) {
    const key = `${c.studentId}::${c.performedDate}`;
    const arr = grouped.get(key) ?? [];
    arr.push(c);
    grouped.set(key, arr);
  }

  const entries: DailyWorkoutEntry[] = [];
  for (const [key, dayItems] of grouped.entries()) {
    const first = dayItems[0];
    const student = studentMap.get(first.studentId);
    const studentHistory = byStudent.get(first.studentId) ?? [];

    let totalSets = 0;
    let totalVolumeKg = 0;
    let maxDurationSec = 0;
    const highlights: DailyWorkoutEntry['highlights'] = [];

    const mappedItems = dayItems.map((c) => {
      const ex = exerciseMap.get(c.exerciseId);
      const exName = ex?.namePt ?? 'Exercício';
      const parsed = parseSetsReps(c.actualReps);
      const sets = c.setsCompleted ?? parsed.sets;
      totalSets += sets;
      totalVolumeKg += Math.round(sets * parsed.repsNumeric * c.actualLoadKg);
      if (c.durationSeconds && c.durationSeconds > maxDurationSec) {
        maxDurationSec = c.durationSeconds;
      }

      const progress = computeExerciseProgress(
        studentHistory,
        c.exerciseId,
        c.performedDate,
        c.actualLoadKg
      );

      if (progress.deltaKg !== null && progress.deltaKg > 0) {
        highlights.push({
          exerciseName: exName,
          loadKg: c.actualLoadKg,
          deltaKg: progress.deltaKg,
        });
      }

      return {
        id: c.id,
        exerciseName: exName,
        actualReps: c.actualReps,
        actualLoadKg: c.actualLoadKg,
        rpe: c.rpe,
        studentNote: c.studentNote,
        progress,
      };
    });

    entries.push({
      key,
      performedDate: first.performedDate,
      studentId: first.studentId,
      studentName: student?.fullName ?? 'Aluno',
      workoutLabel: dayLabelMap.get(first.workoutDayId) ?? 'Treino registrado',
      totalExercises: mappedItems.length,
      totalSets,
      totalVolumeKg,
      durationMinutes: maxDurationSec > 0 ? Math.max(1, Math.round(maxDurationSec / 60)) : 0,
      highlights: highlights.sort((a, b) => b.deltaKg - a.deltaKg),
      items: mappedItems,
    });
  }

  return entries.sort((a, b) => b.performedDate.localeCompare(a.performedDate));
}
