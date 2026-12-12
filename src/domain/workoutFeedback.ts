import type { WorkoutCheckin, WorkoutFeedbackReview } from '../types/domain';

export function groupWorkoutFeedback(checkins: WorkoutCheckin[], reviews: WorkoutFeedbackReview[]) {
  const groups = new Map<string, WorkoutCheckin[]>();
  for (const item of checkins.filter((c) => c.completed)) {
    const key = `${item.studentId}:${item.performedDate}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups].map(([key, items]) => {
    items.sort((a, b) => a.id.localeCompare(b.id));
    const first = items[0];
    const signature = JSON.stringify(items.map((c) => [c.id, c.studentNote ?? '', c.rpe ?? null, c.setsCompleted ?? 0, c.actualLoadKg]));
    const review = reviews.find((r) => r.studentId === first.studentId && r.performedDate === first.performedDate);
    const efforts = items.flatMap((c) => c.rpe === undefined ? [] : [c.rpe]);
    return { key, studentId: first.studentId, date: first.performedDate, signature, review,
      unread: review?.readSignature !== signature,
      resolved: review?.resolved === true && review.readSignature === signature,
      notes: [...new Set(items.map((c) => c.studentNote?.trim()).filter((note): note is string => Boolean(note)))],
      effort: efforts.length ? Math.round(efforts.reduce((a, b) => a + b, 0) / efforts.length) : null,
      duration: Math.max(...items.map((c) => c.durationSeconds ?? 0)), count: items.length,
    };
  }).sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
}
