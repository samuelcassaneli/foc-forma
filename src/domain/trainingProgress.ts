import type { WorkoutCheckin } from '../types/domain';

export function trainedDates(checkins: WorkoutCheckin[], month: string): Set<string> {
  return new Set(checkins.filter((c) => c.completed && c.performedDate.startsWith(`${month}-`)).map((c) => c.performedDate));
}

export function monthlyRetention(checkins: WorkoutCheckin[], month: string, studentIds: string[]) {
  const [year, m] = month.split('-').map(Number);
  const previous = new Date(year, m - 2, 1);
  const priorMonth = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
  const allowed = new Set(studentIds);
  const participants = (prefix: string) => new Set(checkins.filter((c) => allowed.has(c.studentId) && c.completed && c.performedDate.startsWith(`${prefix}-`)).map((c) => c.studentId));
  const before = participants(priorMonth), now = participants(month);
  const returned = [...before].filter((id) => now.has(id)).length;
  return { cohort: before.size, returned, percent: before.size ? Math.round(returned / before.size * 100) : null };
}

export function loadProgress(checkins: WorkoutCheckin[], exerciseId: string) {
  const days = new Map<string, number>();
  for (const c of checkins) {
    if (!c.completed || c.exerciseId !== exerciseId || !Number.isFinite(c.actualLoadKg)) continue;
    days.set(c.performedDate, Math.max(days.get(c.performedDate) ?? 0, c.actualLoadKg));
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, kg]) => ({ date, kg }));
}
