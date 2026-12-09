/**
 * Validação de FORMATO do registro CREF (Conselho Regional de Educação Física).
 *
 * IMPORTANTE: isto confere apenas o formato (ex.: 012345-G/SP). NÃO prova que o CREF existe
 * nem que pertence a quem se cadastrou — os CREFs não oferecem API pública de consulta.
 * A conferência real, quando necessária, é manual no site do CREF da UF.
 *
 * Aceito: 1 a 6 dígitos (não todos zero), sufixo opcional G (graduado) ou P (provisionado),
 * e UF opcional. Espaços, prefixo "CREF" e hífen/barra opcionais são tolerados na digitação.
 * Mesma regra no banco: public.is_valid_cref_format (migração 009).
 */
export const BRAZIL_UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const;

const CREF_PATTERN = /^(\d{1,6})(?:-?([GP]))?(?:\/([A-Z]{2}))?$/;

function compact(raw: string): string {
  return (raw || '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/^CREF:?/, '');
}

export function isValidCrefFormat(raw: string): boolean {
  const match = CREF_PATTERN.exec(compact(raw));
  if (!match) return false;
  const [, number, , uf] = match;
  if (/^0+$/.test(number)) return false;
  if (uf && !(BRAZIL_UFS as readonly string[]).includes(uf)) return false;
  return true;
}

/** Forma canônica para gravar (ex.: "12345g / sp" -> "12345-G/SP"). Retorna null se inválido. */
export function normalizeCref(raw: string): string | null {
  if (!isValidCrefFormat(raw)) return null;
  const [, number, kind, uf] = CREF_PATTERN.exec(compact(raw))!;
  return `${number}${kind ? `-${kind}` : ''}${uf ? `/${uf}` : ''}`;
}

export const CREF_FORMAT_ERROR =
  'CREF com formato inválido. Use apenas o número, com G ou P e a UF opcionais (ex.: 012345-G/SP).';
