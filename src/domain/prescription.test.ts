import { describe, expect, it } from 'vitest';
import { parseTypedNumber, stepNumber, stepReps } from './prescription';

describe('prescription helpers', () => {
  it('parses typed numbers with comma and rejects invalid text', () => {
    expect(parseTypedNumber('12,5')).toBe(12.5);
    expect(parseTypedNumber('40')).toBe(40);
    expect(parseTypedNumber('')).toBeNull();
    expect(parseTypedNumber('abc')).toBeNull();
    expect(parseTypedNumber('3.5', { integer: true })).toBeNull();
    expect(parseTypedNumber('4', { integer: true })).toBe(4);
  });
  it('steps and clamps numeric fields', () => {
    expect(stepNumber(12.5, 1, 0, 999)).toBe(13.5);
    expect(stepNumber(0, -1, 0, 999)).toBe(0);
    expect(stepNumber(60, 15, 0, 600)).toBe(75);
    expect(stepNumber(12, 1, 1, 12)).toBe(12);
  });
  it('steps single reps and ranges, refuses free text', () => {
    expect(stepReps('12', 1)).toBe('13');
    expect(stepReps('8-10', 1)).toBe('9-11');
    expect(stepReps('10 a 12', -1)).toBe('9-11');
    expect(stepReps('1', -1)).toBeNull();
    expect(stepReps('até a falha', 1)).toBeNull();
  });
});
