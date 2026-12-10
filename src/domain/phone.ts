// Telefone brasileiro com DDD: só dígitos, 10 (fixo) ou 11 (celular), máscara (00) 00000-0000.

export const PHONE_REQUIRED_MESSAGE = 'Informe o telefone com DDD.';
export const PHONE_INCOMPLETE_MESSAGE = 'Digite o DDD + número com 10 ou 11 dígitos.';

/** Só os dígitos, no máximo 11 (letras e símbolos são descartados). */
export function phoneDigits(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\D/g, '').slice(0, 11);
}

/** Máscara progressiva: (11) 9999-9999 com 10 dígitos, (11) 99999-9999 com 11. */
export function formatPhone(raw: string | null | undefined): string {
  const d = phoneDigits(raw);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  const split = d.length === 11 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

export function isValidPhone(raw: string | null | undefined): boolean {
  const len = phoneDigits(raw).length;
  return len === 10 || len === 11;
}

/** Mensagem de erro ou null. Vazio só é erro quando o campo é obrigatório. */
export function phoneError(
  raw: string | null | undefined,
  { required = false }: { required?: boolean } = {}
): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return required ? PHONE_REQUIRED_MESSAGE : null;
  return digits.length === 10 || digits.length === 11 ? null : PHONE_INCOMPLETE_MESSAGE;
}

/** Lança o erro de validação (para usar dentro do try do envio). */
export function assertValidPhone(
  raw: string | null | undefined,
  options: { required?: boolean } = {}
): void {
  const msg = phoneError(raw, options);
  if (msg) throw new Error(msg);
}
