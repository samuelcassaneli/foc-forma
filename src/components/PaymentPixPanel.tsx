import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { buildPixPayload } from '../domain/pix';
import type { StudentPayment } from '../types/domain';
import { Button, Field, TextArea } from './ui';
import { useToast } from './ToastProvider';

export function PaymentPixPanel({ payment }: { payment: StudentPayment }) {
  const toast = useToast();
  const [qr, setQr] = useState('');
  let payload = '';
  try {
    payload = buildPixPayload({ key: payment.pixKey || '', receiver: payment.pixReceiverName || '', city: payment.pixCity, amountCents: payment.amountCents });
  } catch { /* Dados legados incompletos: manter copiar chave disponível. */ }
  useEffect(() => {
    let active = true;
    setQr('');
    if (payload) QRCode.toDataURL(payload, { width: 240, margin: 4, errorCorrectionLevel: 'M' })
      .then(value => { if (active) setQr(value); }).catch(() => { if (active) setQr(''); });
    return () => { active = false; };
  }, [payload]);
  if (!payload) return <p className="text-sm text-ink-secondary">O personal precisa conferir a chave Pix e o nome do recebedor para liberar o QR Code.</p>;
  return <section aria-label="Pagar mensalidade com Pix" className="w-full min-w-0 space-y-3 sm:max-w-sm">
    {qr ? <img src={qr} alt="QR Code Pix da mensalidade" width={240} height={240} className="mx-auto max-w-full" /> : <p className="text-sm text-ink-secondary">Use o código copia e cola abaixo para pagar.</p>}
    <p className="text-sm text-ink-secondary">Recebedor: {payment.pixReceiverName}. Confira o nome e o valor no aplicativo do banco antes de pagar.</p>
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
