/**
 * Validação e formatação oficial de CPF (algoritmo Módulo 11 — Receita Federal).
 * Dado sensível sob LGPD: usado exclusivamente para verificação de identidade e anti-duplicidade.
 */
export function cleanCpf(raw: string): string {
  return (raw || '').replace(/\D/g, '').slice(0, 11);
}

export function formatCpf(raw: string): string {
  const digits = cleanCpf(raw);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function isValidCpf(raw: string): boolean {
  const digits = cleanCpf(raw);
  if (digits.length !== 11) return false;
  // Rejeita sequências repetidas inválidas (000.000.000-00, 111.111.111-11, etc.)
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum1 = 0;
  for (let i = 0; i < 9; i++) {
    sum1 += Number(digits[i]) * (10 - i);
  }
  const rem1 = (sum1 * 10) % 11;
  const check1 = rem1 === 10 ? 0 : rem1;
  if (check1 !== Number(digits[9])) return false;

  let sum2 = 0;
  for (let i = 0; i < 10; i++) {
    sum2 += Number(digits[i]) * (11 - i);
  }
  const rem2 = (sum2 * 10) % 11;
  const check2 = rem2 === 10 ? 0 : rem2;
  return check2 === Number(digits[10]);
}

// Mensagens únicas de CPF (frontend e erros do banco traduzidos)
export const CPF_INVALID_MESSAGE = 'CPF inválido, confira os números.';
export const CPF_DUPLICATE_MESSAGE =
  'Este CPF já tem uma conta. Entre com sua senha ou use "Esqueci minha senha" na tela de entrar.';
export const CPF_CONSENT_MESSAGE = 'Autorize o uso do CPF para continuar.';
