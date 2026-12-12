import { useEffect, useState } from 'react';
import { bankPixService } from '../services/bankPixService';
import { parseBankPix } from '../domain/bankPix';
import QRCode from 'qrcode';
import { buildPixPayload } from '../domain/pix';
import type { StudentPayment } from '../types/domain';
import { Button, Field, TextArea } from './ui';
import { useToast } from './ToastProvider';

export function PaymentPixPanel({ payment }: { payment: StudentPayment }) {
  const toast = useToast();
  const [qr, setQr] = useState('');
  const bank = payment.bankQrMode === 'bank';
  let bankDetails;
  try { if (bank && payment.bankQrPayload) bankDetails = parseBankPix(payment.bankQrPayload); } catch { /* Invalid stored payload must not be displayed. */ }
  let payload = '';
  try {
    payload = bank ? bankDetails?.payload || '' : buildPixPayload({ key: payment.pixKey || '', receiver: payment.pixReceiverName || '', city: payment.pixCity, amountCents: payment.amountCents });
  } catch { /* Dados legados incompletos: manter copiar chave disponível. */ }
  useEffect(() => {
    let active = true;
    setQr('');
    if (bank && payload && payment.bankQrPath) {
      const load = () => bankPixService.imageUrl(payment.bankQrPath!).then(value => { if (active) setQr(value); }).catch(() => { if (active) setQr(''); });
      void load();
      const timer = window.setInterval(load, 240000);
      return () => { active = false; window.clearInterval(timer); };
    }
    if (!bank && payload) QRCode.toDataURL(payload, { width: 240, margin: 4, errorCorrectionLevel: 'M' })
      .then(value => { if (active) setQr(value); }).catch(() => { if (active) setQr(''); });
    return () => { active = false; };
  }, [payload, bank, payment.bankQrPath]);
  if (!payload) return <p className="text-sm text-ink-secondary">{bank ? 'O QR do banco está indisponível. Peça ao personal para conferir a imagem ou use a chave alternativa.' : 'O personal precisa conferir a chave Pix e o nome do recebedor para liberar o QR Code.'}</p>;
  return <section aria-label="Pagar mensalidade com Pix" className="w-full min-w-0 space-y-3 sm:max-w-sm">
    {qr ? <img src={qr} alt={bank ? "QR Code Pix do banco" : "QR Code Pix da mensalidade"} onError={() => setQr('')} width={240} height={240} className="mx-auto max-w-full" /> : <p className="text-sm text-ink-secondary">Use o código copia e cola abaixo para pagar.</p>}
    <p className="text-sm text-ink-secondary">{bank ? bankDetails?.amountCents
      ? `QR do banco com valor de ${(bankDetails.amountCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}.${bankDetails.amountCents!==payment.amountCents ? ' Atenção: esse valor é diferente da mensalidade. Confirme com o personal antes de pagar.' : ''}`
      : bankDetails?.kind === 'dynamic' ? 'QR do banco: confira o valor e a validade no aplicativo do banco.' : 'QR do banco sem valor. Digite o valor da mensalidade no aplicativo do banco.'
      : 'QR do sistema: o valor da mensalidade já está incluído.'}</p>
    {bank && bankDetails?.key && <Field label="Chave Pix do QR do banco" htmlFor={`bank-key-${payment.id}`}>
      <TextArea id={`bank-key-${payment.id}`} readOnly value={bankDetails.key} rows={2} />
      <Button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(bankDetails.key!);toast.success('Chave Pix copiada');}catch{toast.info('Selecione a chave no campo acima para copiar.');}}}>Copiar chave do QR do banco</Button>
    </Field>}
    {bank && !bankDetails?.key && <p className="text-sm">O QR dinâmico não contém uma chave para extrair. {payment.pixKey ? 'Você também pode usar a chave alternativa do personal.' : 'Peça uma chave ao personal se precisar pagar manualmente.'}</p>}
    {bank && payment.pixKey && <p className="text-sm break-all">Chave alternativa do personal: {payment.pixKey}</p>}
    <p className="text-sm text-ink-secondary">Recebedor: {bank ? bankDetails?.receiver : payment.pixReceiverName}. Confira o nome e o valor no aplicativo do banco antes de pagar.</p>
    <Field label="Pix copia e cola" htmlFor={`pix-code-${payment.id}`}>
      <TextArea id={`pix-code-${payment.id}`} readOnly value={payload} rows={3} className="w-full break-all text-xs" />
    </Field>
    <Button type="button" variant="primary" onClick={async () => {
      try { await navigator.clipboard.writeText(payload); toast.success('Código Pix copiado'); }
      catch { toast.info('Selecione e copie o código no campo Pix copia e cola.'); }
    }}>Copiar código Pix</Button>
    <p className="text-xs text-ink-secondary">Após pagar, toque em “Já paguei”. A confirmação é feita pelo personal.</p>
  </section>;
}
