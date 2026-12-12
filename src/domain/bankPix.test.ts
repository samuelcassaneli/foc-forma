import { expect, it } from 'vitest';
import { buildPixPayload, crc16 } from './pix';
import { parseBankPix } from './bankPix';
const payload = buildPixPayload({key:'teste@example.com', receiver:'TESTE', amountCents:35099});
it('extrai chave e valor sem alterar o payload do banco', () => {
  expect(parseBankPix(payload)).toMatchObject({key:'teste@example.com',amountCents:35099, payload});
});
it('aceita QR sem valor e rejeita CRC corrompido, texto comum e campos duplicados', () => {
  const noAmount = payload.replace('5406350.99','').slice(0,-4);
  expect(parseBankPix(noAmount + crc16(noAmount)).amountCents).toBeUndefined();
  for (const invalid of [payload.slice(0,-1)+'X','https://example.com', '000201'+payload]) expect(() => parseBankPix(invalid)).toThrow();
});
it('aceita QR dinâmico sem inventar chave nem consultar a URL', () => {
  const field = (id:string,v:string) => id+String(v.length).padStart(2,'0')+v;
  const raw = '000201010212'+field('26',field('00','br.gov.bcb.pix')+field('25','pix.example.com/test'))+'5204000053039865802BR5905TESTE6006CIDADE62070503***6304';
  expect(parseBankPix(raw+crc16(raw))).toMatchObject({kind:'dynamic',key:undefined});
});
it('lê exemplo independente do BR Code e rejeita estrutura inválida mesmo com CRC recalculado', () => {
  const golden='00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
  expect(parseBankPix(golden).key).toBe('123e4567-e12b-12d1-a456-426655440000');
  for(const raw of ['000201'+payload.slice(0,-4),payload.replace('5303986','5303840').slice(0,-4),payload.replace('5905TESTE','5906TESTE').slice(0,-4)]) expect(()=>parseBankPix(raw+crc16(raw))).toThrow();
});
it('rejeita identificador de transação ausente mesmo com CRC válido', () => {
  const raw=payload.replace('62070503***','62070103ABC').slice(0,-4);
  expect(()=>parseBankPix(raw+crc16(raw))).toThrow();
});
