import { describe, expect, it } from 'vitest';
import { cleanCpf, formatCpf, isValidCpf } from './cpf';

describe('Validação e formatação de CPF', () => {
  it('valida CPFs matematicamente válidos (com e sem pontuação)', () => {
    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('11144477735')).toBe(true);
  });

  it('rejeita CPFs inválidos, curtos ou com dígitos repetidos', () => {
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('00000000000')).toBe(false);
    expect(isValidCpf('52998224726')).toBe(false);
    expect(isValidCpf('123456')).toBe(false);
    expect(isValidCpf('')).toBe(false);
  });

  it('limpa e formata CPF corretamente', () => {
    expect(cleanCpf('529.982.247-25')).toBe('52998224725');
    expect(formatCpf('52998224725')).toBe('529.982.247-25');
  });
});
