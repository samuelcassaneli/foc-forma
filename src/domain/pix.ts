import { currentMonthIsoLocal } from '../lib/dates';

/** BR Code estático: Manual de Padrões para Iniciação do Pix, Banco Central. */
export function crc16(value: string): string {
  let crc = 0xffff;
  for (let i = 0; i < value.length; i++) {
    crc ^= value.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
export function normalizePixKey(key: string): string {
  const value = key.trim();
  if (/^\+[\d\s().-]+$/.test(value)) return '+' + value.replace(/\D/g, '');
  if (/^[\d\s./-]+$/.test(value)) return value.replace(/\D/g, '');
  return value;
}
function text(value: string, limit: number): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    .replace(/[^A-Z0-9 $%*+\-./:]/g, '').trim().slice(0, limit);
}
export function buildPixPayload(input: { key: string; receiver: string; city?: string; amountCents: number }): string {
  const key = normalizePixKey(input.key);
  const receiver = text(input.receiver, 25);
  if (!key || key.length > 77 || !/^[\x21-\x7e]+$/.test(key) || !receiver) throw new Error('Informe uma chave Pix válida e o nome do recebedor.');
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0 || input.amountCents > 99999999999) throw new Error('Valor da mensalidade inválido.');
  const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value;
  const payload = field('00', '01') + field('26', field('00', 'br.gov.bcb.pix') + field('01', key))
    + field('52', '0000') + field('53', '986') + field('54', (input.amountCents / 100).toFixed(2))
    + field('58', 'BR') + field('59', receiver) + field('60', text(input.city || 'BRASIL', 15) || 'BRASIL')
    + field('62', field('05', '***')) + '6304';
  return payload + crc16(payload);
}
export function receivedThisMonth(payments: Array<{ status: string; paidAt?: string; amountCents: number }>, now = new Date()): number {
  const month = currentMonthIsoLocal(now);
  return payments.reduce((sum, p) => {
    const date = p.paidAt ? new Date(p.paidAt) : null;
    return sum + (p.status === 'pago' && date && !Number.isNaN(date.getTime()) && currentMonthIsoLocal(date) === month ? p.amountCents : 0);
  }, 0);
}
