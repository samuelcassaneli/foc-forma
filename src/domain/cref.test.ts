import { describe, expect, it } from 'vitest';
import { isValidCrefFormat, normalizeCref } from './cref';

describe('CREF — validação de formato (não comprova registro real)', () => {
  it('aceita número com G/P e UF opcionais', () => {
    for (const ok of [
      '012345-G/SP',
      '123456',
      '12345-P',
      '1234/RJ',
      'cref 012345 g/sp',
      '98765G/MG',
    ]) {
      expect(isValidCrefFormat(ok), ok).toBe(true);
    }
  });

  it('rejeita vazio e formatos absurdos', () => {
    for (const bad of [
      '',
      '   ',
      'abc',
      '000000-G/SP',
      '1234567',
      '12345-X/SP',
      '12345-G/XX',
      '12-34',
      'CREF',
      '12345-G/SP/RJ',
    ]) {
      expect(isValidCrefFormat(bad), bad).toBe(false);
    }
  });

  it('normaliza para a forma canônica', () => {
    expect(normalizeCref(' cref 012345 g / sp ')).toBe('012345-G/SP');
    expect(normalizeCref('12345')).toBe('12345');
    expect(normalizeCref('lixo')).toBeNull();
  });
});
