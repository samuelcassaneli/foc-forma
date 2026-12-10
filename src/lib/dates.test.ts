import { describe, expect, it } from 'vitest';
import { addDaysToIsoDate, currentMonthIsoLocal, todayIsoLocal } from './dates';

describe('A7 — "hoje" no fuso de São Paulo', () => {
  it('23h30 em São Paulo (02h30 UTC do dia seguinte) ainda é hoje no Brasil', () => {
    const lateNight = new Date('2026-12-11T02:30:00Z'); // 10/12 23:30 em São Paulo
    expect(lateNight.toISOString().slice(0, 10)).toBe('2026-12-11'); // o bug antigo
    expect(todayIsoLocal(lateNight)).toBe('2026-12-10');
  });

  it('virada do mês e do ano também seguem o horário de São Paulo', () => {
    expect(currentMonthIsoLocal(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12');
    expect(todayIsoLocal(new Date('2027-01-01T03:00:00Z'))).toBe('2027-01-01');
  });

  it('soma dias no calendário sem deslocar por fuso', () => {
    expect(addDaysToIsoDate('2026-12-10', 60)).toBe('2027-02-08');
    expect(addDaysToIsoDate('2026-02-28', 1)).toBe('2026-03-01');
  });
});
