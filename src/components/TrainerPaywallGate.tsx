import { useState } from 'react';
import { ArrowRight, CheckCircle2, CreditCard, Lock, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { BILLING_CONFIG, formatBrlFromCents } from '../lib/billingConfig';
import type { TrainerSubscriptionAccess } from '../types/domain';
import { BrandMark, Button, Card, StatusBadge } from './ui';
import { useToast } from './ToastProvider';

interface TrainerPaywallGateProps {
  access: TrainerSubscriptionAccess;
  onRecheck: () => Promise<void>;
}

const PAYWALL_BENEFITS = [
  'Alunos ilimitados (sem taxa extra por aluno)',
  'Prescrição com 44 exercícios + animações HD + vídeos próprios',
  'Avaliação física Pollock 3/7 dobras com relatório em PDF',
  'Check-in em tempo real na academia e histórico de cargas',
  'Convites exclusivos com link e QR Code para WhatsApp',
  'Gestão de pagamentos dos alunos com Pix integrado',
  'Perfil público para captação no diretório oficial',
  'PWA instalável e offline-first com conformidade LGPD',
];

export function TrainerPaywallGate({ access, onRecheck }: TrainerPaywallGateProps) {
  const { user, signOut } = useAuth();
  const toast = useToast();
  const [startingCheckout, setStartingCheckout] = useState(false);
  const [checking, setChecking] = useState(false);
  const [setupNote, setSetupNote] = useState<string | null>(null);

  if (!user) return null;

  const priceLabel = formatBrlFromCents(
    access.monthlyAmountCents || BILLING_CONFIG.monthlyPriceCents,
  );

  const needsCardUpdate = access.status === 'inadimplente' || access.status === 'em_carencia';

  const handleSubscribe = async () => {
    setStartingCheckout(true);
    setSetupNote(null);
    try {
      if (needsCardUpdate) {
        window.location.assign(await dataService.getManagePaymentUrl(access));
        return;
      }
      const res = await dataService.startTrainerCheckout();
      if (res.alreadyActive) {
        await onRecheck();
        return;
      }
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setSetupNote(res.message || 'Pagamento indisponível no momento. Tente novamente.');
    } catch (err) {
      toast.error(
        'Não foi possível abrir o pagamento',
        err instanceof Error ? err.message : 'Tente novamente em instantes.',
      );
    } finally {
      setStartingCheckout(false);
    }
  };

  const handleRecheck = async () => {
    setChecking(true);
    try {
      await onRecheck();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-dvh bg-canvas px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandMark />
          <Button type="button" variant="ghost" onClick={() => void signOut()} className="text-xs">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sair da conta
          </Button>
        </div>

        <Card as="section" className="overflow-hidden rounded-sheet">
          <div className="space-y-3 border-b border-line bg-surface-subtle px-6 py-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge tone="warning">
                <Lock className="h-3 w-3" aria-hidden="true" />
                {access.status === 'inadimplente'
                  ? 'Assinatura em atraso'
                  : access.status === 'cancelado'
                    ? 'Assinatura cancelada'
                    : 'Assinatura necessária'}
              </StatusBadge>
              <span className="text-xs text-ink-muted">{user.email}</span>
            </div>

            <h1 className="font-display text-2xl font-bold sm:text-3xl">
              Ative sua assinatura para liberar o painel do personal
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {needsCardUpdate
                ? 'Não conseguimos cobrar sua assinatura. Atualize o cartão no Mercado Pago para liberar o painel novamente.'
                : `Teste ${BILLING_CONFIG.trialDays} dias grátis. Depois, ${priceLabel}/mês com alunos ilimitados. Cancele quando quiser.`}
            </p>
          </div>

          <div className="p-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 rounded-card border border-brand-line bg-brand-soft p-4">
              <div>
                <p className="text-xs font-semibold text-brand-ink">{BILLING_CONFIG.planName}</p>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Acesso completo ao app para você e todos os seus alunos.
                </p>
                {BILLING_CONFIG.savingsVsCompetitorCents > 0 && (
                  <p className="mt-1 text-xs font-medium text-brand-ink">
                    {formatBrlFromCents(BILLING_CONFIG.savingsVsCompetitorCents)} a menos por mês
                    que o líder do mercado (
                    {formatBrlFromCents(
                      BILLING_CONFIG.savingsVsCompetitorCents + BILLING_CONFIG.monthlyPriceCents,
                    )}
                    ).
                  </p>
                )}
              </div>
              <p className="font-display text-3xl font-bold text-ink tabular-nums">
                {priceLabel}
                <span className="text-sm font-normal text-ink-secondary">/mês</span>
              </p>
            </div>

            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {PAYWALL_BENEFITS.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs text-ink">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            {setupNote && (
              <div
                role="status"
                className="rounded-control border border-warning-line bg-warning-soft px-4 py-3 text-xs text-warning"
              >
                {setupNote}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <Button type="button" variant="secondary" disabled={checking} onClick={handleRecheck}>
                <RefreshCw
                  className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {checking ? 'Verificando...' : 'Já assinei · Verificar acesso'}
              </Button>

              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={startingCheckout}
                onClick={handleSubscribe}
                className="px-6"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                {startingCheckout
                  ? 'Abrindo Mercado Pago...'
                  : needsCardUpdate
                    ? 'Atualizar cartão'
                    : `Começar ${BILLING_CONFIG.trialDays} dias grátis`}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Pagamento processado pelo Mercado Pago. O FOC Forma nunca vê nem guarda o número do
              seu cartão.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
