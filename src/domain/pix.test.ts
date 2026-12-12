import { describe, expect, it } from 'vitest';
import { buildPixPayload, crc16, normalizePixKey, receivedThisMonth } from './pix';

describe('Pix BR Code', () => {
  it('usa CRC16 CCITT-FALSE e valor exato em reais', () => {
    expect(crc16('123456789')).toBe('29B1');
    const code = buildPixPayload({ key: 'teste@example.com', receiver: 'João da Silva', city: 'São Paulo', amountCents: 35099 });
    expect(code).toContain('0014br.gov.bcb.pix');
    expect(code).toContain('5406350.99');
    expect(code).toContain('5913JOAO DA SILVA');
    expect(code).toContain('6009SAO PAULO');
    expect(code).toContain('62070503***');
    expect(code.slice(-4)).toBe(crc16(code.slice(0, -4)));
  });
  it('normaliza CPF/CNPJ e telefone sem modificar chave aleatória', () => {
    expect(normalizePixKey('123.456.789-09')).toBe('12345678909');
    expect(normalizePixKey('+55 (11) 99999-9999')).toBe('+5511999999999');
    expect(normalizePixKey('aabbccdd-1234-4567-8901-123456789abc')).toBe('aabbccdd-1234-4567-8901-123456789abc');
  });
  it('recusa dados ausentes, caracteres inválidos e valores inválidos', () => {
    for (const amountCents of [0, -1, NaN, Infinity, 1.5]) {
      expect(() => buildPixPayload({ key: 'a@b.com', receiver: 'Joao', amountCents })).toThrow();
    }
    expect(() => buildPixPayload({ key: '', receiver: 'Joao', amountCents: 100 })).toThrow();
    expect(() => buildPixPayload({ key: 'a@b.com', receiver: '', amountCents: 100 })).toThrow();
  });
  it('recebido no mês usa pagamento confirmado e fuso de São Paulo, não competência', () => {
    expect(receivedThisMonth([
      { status: 'pago', amountCents: 100, paidAt: '2026-12-01T02:59:00Z' },
      { status: 'pago', amountCents: 200, paidAt: '2026-12-01T03:00:00Z' },
      { status: 'aguardando_confirmacao', amountCents: 500, paidAt: '2026-12-10T12:00:00Z' },
      { status: 'pago', amountCents: 700 },
    ], new Date('2026-12-12T12:00:00Z'))).toBe(200);
  });
});
