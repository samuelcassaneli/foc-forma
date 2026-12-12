import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { ArrowRight, CreditCard, ExternalLink, Lock, Receipt, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSubscriptionAccess } from '../../context/SubscriptionAccessContext';
import { useToast } from '../../components/ToastProvider';
import { Card, Button, StatusBadge, formatDatePtBr, Skeleton } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { BILLING_CONFIG, formatBrlFromCents } from '../../lib/billingConfig';
import { isOwnerExempt } from '../../lib/ownerBypass';
import type {
  TrainerInvoice,
  TrainerInvoiceStatus,
  TrainerSubscriptionStatus,
} from '../../types/domain';

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const STATUS_LABEL: Record<TrainerSubscriptionStatus, { label: string; tone: Tone }> = {
  ativo: { label: 'Ativa', tone: 'success' },
  trial: { label: 'Teste grátis', tone: 'brand' },
  cortesia: { label: 'Cortesia', tone: 'success' },
  em_carencia: { label: 'Pagamento pendente', tone: 'danger' },
  inadimplente: { label: 'Bloqueada por falta de pagamento', tone: 'danger' },
  cancelado: { label: 'Cancelada', tone: 'neutral' },
  pendente: { label: 'Aguardando pagamento', tone: 'warning' },
  sem_assinatura: { label: 'Sem assinatura', tone: 'warning' },
};

const INVOICE_LABEL: Record<TrainerInvoiceStatus, { label: string; tone: Tone }> = {
  aprovado: { label: 'Pago', tone: 'success' },
  pendente: { label: 'Pendente', tone: 'warning' },
  falhou: { label: 'Recusado', tone: 'danger' },
  estornado: { label: 'Estornado', tone: 'neutral' },
};

function formatCardExpiry(month?: number, year?: number): string | null {
  if (!month || !year) return null;
  return `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`;
}

/**
 * Minha Assinatura (/app/personal/assinatura): status, teste grátis, próxima cobrança, cartão
 * (só bandeira, final e validade — PCI via Mercado Pago), troca de cartão e histórico de faturas.
 * Fica acessível mesmo com o painel bloqueado, para o personal regularizar a assinatura.
 */
export function SubscriptionPage() {
  const { user } = useAuth();
  const { access, refresh } = useSubscriptionAccess();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [invoices, setInvoices] = useState<TrainerInvoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Checkout não aberto (pós-confirmação) ou pagamento cancelado/recusado no Mercado Pago
  const [checkoutFailed, setCheckoutFailed] = useState(searchParams.get('checkout') === 'falhou');
  // F2: motivo real vindo da ativação (ex.: e-mail igual ao da conta do Mercado Pago)
  const location = useLocation();
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(
    ((location.state as { checkoutMessage?: string } | null)?.checkoutMessage ?? null)
  );
  const [mpReturnChecked, setMpReturnChecked] = useState(false);

  const ownerExempt = isOwnerExempt(user);

  useEffect(() => {
    if (!user) return;
    let active = true;
    dataService
      .listMyInvoices(user)
      .then((rows) => {
        if (active) setInvoices(rows);
      })
      .finally(() => {
        if (active) setLoadingInvoices(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Retorno do checkout do Mercado Pago: o webhook pode levar alguns segundos para confirmar.
  // Parâmetros lidos uma vez só: limpar a URL não pode cancelar a rechecagem agendada.
  const [returnedFromMp] = useState(searchParams.get('retorno') === 'mp');
  useEffect(() => {
    if (searchParams.get('checkout') || searchParams.get('retorno')) {
      setSearchParams({}, { replace: true });
    }
    if (!returnedFromMp) return;
    toast.info(
      'Pagamento em processamento',
      'Assim que o Mercado Pago confirmar, seu painel é liberado automaticamente.'
    );
    const timer = window.setTimeout(() => {
      void refresh().finally(() => setMpReturnChecked(true));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!user) return null;

  if (ownerExempt) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Minha Assinatura
        </h1>
        <Card as="section" className="p-6">
          <StatusBadge tone="success">Conta do proprietário</StatusBadge>
          <p className="mt-3 text-sm text-ink-secondary">
            Esta conta tem acesso completo ao FOC Forma, sem cobrança e sem bloqueio.
          </p>
        </Card>
      </div>
    );
  }

  const status = access?.status ?? 'sem_assinatura';
  const statusInfo = STATUS_LABEL[status];
  const amountLabel = formatBrlFromCents(
    access?.monthlyAmountCents || BILLING_CONFIG.monthlyPriceCents
  );
  const hasCard = Boolean(access?.cardLast4);
  const cardExpiry = formatCardExpiry(access?.cardExpMonth, access?.cardExpYear);
  const canSubscribe =
    status === 'sem_assinatura' || status === 'pendente' || status === 'cancelado';
  const nextBilling = access?.nextBillingDate || access?.currentPeriodEnd;

  const handleSubscribe = async () => {
    setRedirecting(true);
    try {
      const res = await dataService.startTrainerCheckout();
      if (res.alreadyActive) {
        await refresh();
        return;
      }
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      toast.info('Pagamento indisponível', res.message || 'Tente novamente em instantes.');
      if (res.message) {
        setCheckoutMessage(res.message);
        setCheckoutFailed(true);
      }
    } finally {
      setRedirecting(false);
    }
  };

  const handleManageCard = async () => {
    setRedirecting(true);
    try {
      window.location.assign(await dataService.getManagePaymentUrl(access));
    } finally {
      setRedirecting(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Minha Assinatura
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {BILLING_CONFIG.planName} · {amountLabel}/mês
          </p>
        </div>
        <Button type="button" variant="secondary" disabled={refreshing} onClick={handleRefresh}>
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          {refreshing ? 'Atualizando...' : 'Atualizar status'}
        </Button>
      </div>

      {(checkoutFailed || (mpReturnChecked && access && !access.hasAccess)) && canSubscribe && (
        <section
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-warning-line bg-warning-soft p-4"
        >
          <p className="text-sm text-warning">
            {checkoutFailed
              ? checkoutMessage || 'Não foi possível abrir o pagamento agora.'
              : 'O pagamento não foi concluído no Mercado Pago.'}{' '}
            Sua conta está criada e nada foi perdido: tente de novo quando quiser.
          </p>
          <Button
            type="button"
            variant="dark"
            disabled={redirecting}
            onClick={() => {
              setCheckoutFailed(false);
              void handleSubscribe();
            }}
          >
            Tentar de novo
          </Button>
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card as="section" className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-ink">Status</h2>
            <StatusBadge tone={statusInfo.tone}>{statusInfo.label}</StatusBadge>
          </div>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {status === 'trial' && access?.trialEndsAt && (
              <div>
                <dt className="text-xs text-ink-secondary">Teste grátis até</dt>
                <dd className="font-medium text-ink">{formatDatePtBr(access.trialEndsAt)}</dd>
              </div>
            )}
            {nextBilling && status !== 'cancelado' && (
              <div>
                <dt className="text-xs text-ink-secondary">Próxima cobrança</dt>
                <dd className="font-medium text-ink">{formatDatePtBr(nextBilling)}</dd>
              </div>
            )}
            {status === 'em_carencia' && access?.gracePeriodEndsAt && (
              <div>
                <dt className="text-xs text-ink-secondary">Acesso garantido até</dt>
                <dd className="font-medium text-danger">
                  {formatDatePtBr(access.gracePeriodEndsAt)}
                </dd>
              </div>
            )}
            {access?.lastPaymentFailureReason &&
              (status === 'em_carencia' || status === 'inadimplente') && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-ink-secondary">Motivo da recusa</dt>
                  <dd className="font-medium text-ink">{access.lastPaymentFailureReason}</dd>
                </div>
              )}
          </dl>
          {canSubscribe && (
            <Button
              type="button"
              variant="dark"
              disabled={redirecting}
              onClick={handleSubscribe}
              className="min-h-12 w-full sm:w-auto"
            >
              <CreditCard className="h-4 w-4 text-brand" aria-hidden="true" />
              {redirecting
                ? 'Abrindo Mercado Pago...'
                : status === 'sem_assinatura'
                  ? `Começar ${BILLING_CONFIG.trialDays} dias grátis`
                  : `Assinar por ${amountLabel}/mês`}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </Card>

        <Card as="section" className="space-y-4 p-5">
          <h2 className="font-display text-lg font-semibold text-ink">Forma de pagamento</h2>
          {hasCard ? (
            <p className="text-sm text-ink">
              <span className="font-medium capitalize">{access?.cardBrand || 'Cartão'}</span> final{' '}
              <span className="tabular-nums">{access?.cardLast4}</span>
              {cardExpiry && (
                <span className="text-ink-secondary">
                  {' '}
                  · validade <span className="tabular-nums">{cardExpiry}</span>
                </span>
              )}
            </p>
          ) : status === 'cortesia' ? null : (
            <p className="text-sm text-ink-secondary">Nenhum cartão confirmado ainda.</p>
          )}
          {status === 'cortesia' && (
            <p className="text-sm text-ink-secondary">
              Sua conta é cortesia: sem cobrança e sem cartão no Mercado Pago.
            </p>
          )}
          {!canSubscribe && status !== 'cortesia' && (
            <Button
              type="button"
              variant={status === 'em_carencia' || status === 'inadimplente' ? 'dark' : 'secondary'}
              disabled={redirecting}
              onClick={handleManageCard}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Trocar cartão no Mercado Pago
            </Button>
          )}
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted">
            <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />O cartão é guardado pelo
            Mercado Pago. O FOC Forma vê apenas a bandeira, o final e a validade para avisar você
            antes de vencer.
          </p>
        </Card>
      </div>

      <Card as="section" className="p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <Receipt className="h-4 w-4 text-brand-ink" aria-hidden="true" />
          Histórico de cobranças
        </h2>
        {loadingInvoices ? (
          <div role="status" className="mt-4 space-y-2"><span className="sr-only">Carregando cobranças...</span><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        ) : invoices.length === 0 ? (
          <p className="mt-4 text-sm text-ink-secondary">
            Nenhuma cobrança ainda. Durante o teste grátis nada é cobrado.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {invoices.map((inv) => {
              const info = INVOICE_LABEL[inv.status];
              return (
                <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink tabular-nums">
                      {formatBrlFromCents(inv.amountCents)}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {formatDatePtBr(inv.paidAt || inv.createdAt)}
                      {inv.cardLast4 ? ` · cartão final ${inv.cardLast4}` : ''}
                      {inv.failureReason ? ` · ${inv.failureReason}` : ''}
                    </p>
                  </div>
                  <StatusBadge tone={info.tone}>{info.label}</StatusBadge>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
