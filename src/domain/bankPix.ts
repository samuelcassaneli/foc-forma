import { crc16 } from './pix';
export interface BankPix { payload: string; key?: string; amountCents?: number; kind: 'static' | 'dynamic'; receiver: string }
const invalid = () => new Error('A imagem precisa conter um QR Code Pix válido e legível. Envie outra imagem ou ajuste o recorte.');
function fields(value: string): Map<string,string> {
  const result = new Map<string,string>();
  for (let i=0; i<value.length;) {
    const header=value.slice(i,i+4);
    if (!/^\d{4}$/.test(header)) throw invalid();
    const id=header.slice(0,2), length=Number(header.slice(2));
    if (!length || i+4+length>value.length || result.has(id)) throw invalid();
    result.set(id,value.slice(i+4,i+4+length)); i+=4+length;
  }
  return result;
}
export function parseBankPix(payload: string): BankPix {
  if (payload.length>1024 || !/6304[\dA-F]{4}$/i.test(payload) || crc16(payload.slice(0,-4))!==payload.slice(-4).toUpperCase()) throw invalid();
  const f=fields(payload);
  if (f.get('00')!=='01' || f.get('53')!=='986' || f.get('58')!=='BR' || !/^\d{4}$/.test(f.get('52')||'') || !f.get('59') || !f.get('60') || !f.get('62')) throw invalid();
  if (f.has('01') && !['11','12'].includes(f.get('01')!)) throw invalid();
  if (!/^(?:\*\*\*|[a-zA-Z0-9]{1,25})$/.test(fields(f.get('62')!).get('05') || '') || f.get('59')!.length>25 || f.get('60')!.length>15) throw invalid();
  const accounts=[...f].filter(([id])=>Number(id)>=26 && Number(id)<=51).map(([,v])=>fields(v)).filter(a=>a.get('00')?.toLowerCase()==='br.gov.bcb.pix');
  if (accounts.length!==1) throw invalid();
  const key=accounts[0].get('01'), url=accounts[0].get('25');
  if ((!key && !url) || (key && url) || (key && (key.length>77 || !/^[\x21-\x7e]+$/.test(key))) || (url && (url.length>77 || !/^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?][^\s]*)?$/i.test(url)))) throw invalid();
  const amount=f.get('54');
  if (amount && (!/^\d{1,10}(\.\d{2})?$/.test(amount) || Number(amount)<=0)) throw invalid();
  return {payload,key,kind:key?'static':'dynamic',amountCents:amount?Math.round(Number(amount)*100):undefined,receiver:f.get('59')!};
}
