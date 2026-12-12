import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Mail, MessageCircle, QrCode, X } from 'lucide-react';
import { Button, ICON_STROKE, IconButton } from './ui';
import { useToast } from './ToastProvider';
import { appAbsoluteUrl } from '../lib/appBase';

interface InviteQrPanelProps {
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  trainerName: string;
  inviteToken?: string;
  onResendEmail?: () => Promise<void>;
  onClose: () => void;
}

export function buildStudentInviteUrl(inviteToken?: string): string {
  if (inviteToken) {
    return appAbsoluteUrl(`/convite/${inviteToken}`);
  }
  return appAbsoluteUrl('/entrar');
}

export function InviteQrPanel({
  studentName,
  studentEmail,
  studentPhone,
  trainerName,
  inviteToken,
  onResendEmail,
  onClose,
}: InviteQrPanelProps) {
  const toast = useToast();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [resending, setResending] = useState(false);

  const inviteUrl = buildStudentInviteUrl(inviteToken);
  const inviteMessage = `Olá ${studentName}! Sou ${trainerName} e criei seu convite exclusivo no FOC Forma. Acesse o link abaixo${studentEmail ? ` com o e-mail ${studentEmail}` : ''} para criar sua senha, preencher seu perfil e liberar seus treinos:\n${inviteUrl}`;

  const digits = (studentPhone || '').replace(/\D/g, '');
  const whatsappUrl = digits
    ? `https://wa.me/${digits.startsWith('55') ? digits : `55${digits}`}?text=${encodeURIComponent(inviteMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(inviteMessage)}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#16181C',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [inviteUrl]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado`, 'Pronto para enviar ao aluno.');
    } catch {
      toast.info(label, text);
    }
  };

  const handleResend = async () => {
    if (!onResendEmail) return;
    setResending(true);
    try {
      await onResendEmail();
    } finally {
      setResending(false);
    }
  };

  return (
    <section
      aria-label="Compartilhar convite exclusivo do aluno"
      className="foc-enter space-y-4 rounded-card border border-brand-line bg-brand-soft p-5 shadow-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
            <QrCode className="h-4 w-4 text-brand-ink" strokeWidth={ICON_STROKE} aria-hidden="true" />
            Convite exclusivo de {studentName}
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {studentEmail ? (
              <>
                Link pessoal e intransferível vinculado ao e-mail <strong>{studentEmail}</strong> e
                ao seu perfil de personal.
              </>
            ) : (
              <>
                Link pessoal: envie só para o aluno (pelo WhatsApp). Ao abrir, ele informa o
                próprio e-mail e cria a senha.
              </>
            )}
          </p>
        </div>
        <IconButton icon={X} label="Fechar painel de convite" onClick={onClose} className="hover:bg-surface" />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[180px_1fr] items-center">
        <div className="flex flex-col items-center justify-center rounded-card border border-border bg-surface p-3">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code de convite para ${studentName}`}
              className="h-40 w-40"
            />
          ) : (
            <div className="flex h-40 w-40 items-center justify-center text-xs text-ink-secondary">
              Gerando QR...
            </div>
          )}
          <span className="mt-1.5 text-[11px] font-medium text-ink-secondary">
            Escaneie com a câmera
          </span>
        </div>

        <div className="space-y-3 min-w-0">
          <div className="rounded-control border border-border bg-surface px-3 py-2">
            <p className="text-[11px] font-semibold text-brand-ink">Link único do convite</p>
            <p className="mt-0.5 truncate font-mono text-xs text-ink">{inviteUrl}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-control bg-ink px-4 text-sm font-semibold text-canvas transition-colors hover:bg-ink-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <MessageCircle className="h-4 w-4 text-brand" strokeWidth={ICON_STROKE} aria-hidden="true" />
              Enviar no WhatsApp
            </a>
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleCopy(inviteUrl, 'Link do convite')}
            >
              <Copy className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              Copiar link
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleCopy(inviteMessage, 'Mensagem de convite')}
            >
              <Copy className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              Copiar texto
            </Button>
            {onResendEmail && (
              <Button
                type="button"
                variant="primary"
                disabled={resending}
                onClick={handleResend}
              >
                <Mail className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                {resending ? 'Enviando...' : 'Reenviar e-mail'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
