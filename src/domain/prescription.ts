/** Pure helpers for the prescription fields of the workout builder. */

export const PRESCRIPTION_LIMITS = {
  sets: { min: 1, max: 12, step: 1 },
  loadKg: { min: 0, max: 999, step: 1 },
  restSeconds: { min: 0, max: 600, step: 15 },
  reps: { min: 1, max: 100 },
} as const;

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Parses typed numbers accepting comma as decimal separator. Empty/invalid -> null. */
export function parseTypedNumber(raw: string, { integer = false } = {}): number | null {
  const text = raw.trim().replace(',', '.');
  if (!text) return null;
  if (integer ? !/^\d+$/.test(text) : !/^\d+(\.\d*)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Steps a numeric field, snapping to the step grid (12.5 +1 -> 13.5; 50 +15 -> 65). */
export function stepNumber(value: number, delta: number, min: number, max: number): number {
  const next = Math.round((value + delta) * 100) / 100;
  return clampNumber(next, min, max);
}

const RANGE = /^(\d+)\s*([-–]|a)\s*(\d+)$/i;

/**
 * Steps a reps prescription: "12" -> "13", "8-10" -> "9-11".
 * Returns null when the text is not numeric (e.g. "até a falha") so the UI disables the buttons.
 */
export function stepReps(reps: string, delta: number): string | null {
  const text = reps.trim();
  const { min, max } = PRESCRIPTION_LIMITS.reps;
  if (/^\d+$/.test(text)) {
    const next = Number(text) + delta;
    return next < min || next > max ? null : String(next);
  }
  const range = RANGE.exec(text);
  if (!range) return null;
  const low = Number(range[1]) + delta;
  const high = Number(range[3]) + delta;
  if (low < min || high > max) return null;
  return `${low}-${high}`;
}
