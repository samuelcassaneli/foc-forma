import { describe, expect, it } from 'vitest';
import { ageInYears, isPlausibleBirthDate } from './birthDate';
import { calculateAge, formatAgeSex } from './assessment';

describe('nascimento plausível (NASCIMENTO-NAO-SEI-SPEC)', () => {
  const today = '2026-12-11';
  it('barra hoje, futuro, data inexistente e idade fora de 5–100', () => {
    expect(isPlausibleBirthDate('2026-12-11', today)).toBe(false);
    expect(isPlausibleBirthDate('2027-01-01', today)).toBe(false);
    expect(isPlausibleBirthDate('2023-06-01', today)).toBe(false); // 3 anos
    expect(isPlausibleBirthDate('1925-01-01', today)).toBe(false); // 101 anos
    expect(isPlausibleBirthDate('1990-02-30', today)).toBe(false);
    expect(isPlausibleBirthDate('11/12/1990', today)).toBe(false);
  });
  it('aceita data real', () => {
    expect(isPlausibleBirthDate('1993-05-01', today)).toBe(true);
    expect(isPlausibleBirthDate('2021-12-10', today)).toBe(true); // 5 anos
  });
  it('idade exibida é a real (sem piso de 12); o clamp fica só no cálculo da avaliação', () => {
    expect(ageInYears('2018-12-12', today)).toBe(7);
    expect(formatAgeSex('2018-12-12', 'M', today)).toBe('7 anos · Masculino');
    // Data implausível (hoje, 1 ano) não mostra idade
    expect(formatAgeSex('2026-12-11', undefined, today)).toBe('Nascimento não informado · Sexo não informado');
    expect(formatAgeSex('2025-12-11', 'F', today)).toBe('Nascimento não informado · Feminino');
    expect(formatAgeSex('2020-12-11', 'F', today)).toBe('6 anos · Feminino');
    expect(formatAgeSex(undefined, undefined, today)).toBe('Nascimento não informado · Sexo não informado');
    expect(calculateAge('2018-12-12', today)).toBe(12);
    expect(calculateAge('1993-05-01', today)).toBe(33);
  });
});
