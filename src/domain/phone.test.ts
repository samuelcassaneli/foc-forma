import { describe, expect, it } from 'vitest';
import {
  formatPhone,
  isValidPhone,
  phoneDigits,
  phoneError,
  PHONE_INCOMPLETE_MESSAGE,
  PHONE_REQUIRED_MESSAGE,
} from './phone';

describe('telefone com DDD', () => {
  it('descarta letras e símbolos e limita a 11 dígitos', () => {
    expect(phoneDigits('ab(11) 9x8765-4321 999')).toBe('11987654321');
    expect(formatPhone('abc')).toBe('');
  });

  it('máscara progressiva', () => {
    expect(formatPhone('1')).toBe('(1');
    expect(formatPhone('11')).toBe('(11');
    expect(formatPhone('119')).toBe('(11) 9');
    expect(formatPhone('119876')).toBe('(11) 9876');
    expect(formatPhone('1132345678')).toBe('(11) 3234-5678');
    expect(formatPhone('11987654321')).toBe('(11) 98765-4321');
  });

  it('aceita só 10 ou 11 dígitos', () => {
    expect(isValidPhone('(11) 3234-5678')).toBe(true);
    expect(isValidPhone('(11) 98765-4321')).toBe(true);
    expect(isValidPhone('1234')).toBe(false);
    expect(phoneError('1234')).toBe(PHONE_INCOMPLETE_MESSAGE);
    expect(phoneError('', { required: true })).toBe(PHONE_REQUIRED_MESSAGE);
    expect(phoneError('')).toBeNull();
    expect(phoneError('119876543210')).toBe(PHONE_INCOMPLETE_MESSAGE);
  });
});
