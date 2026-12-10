// Regras da cortesia (isenção concedida pelo dono). Sem dependências do Deno para ser testável
// no Vitest (src/domain/courtesy.test.ts).

export const COURTESY_PLAN_CODE = 'cortesia_admin';

/** Campos gravados em trainer_subscriptions ao virar cortesia: sem cobrança, sem prazos. */
export function courtesySubscriptionPatch(nowIso: string): Record<string, unknown> {
  return {
    status: 'cortesia',
    plan_code: COURTESY_PLAN_CODE,
    monthly_amount_cents: 0,
    provider: 'admin',
    // O preapproval já foi cancelado no MP: não fica id nem dado de cobrança pendurado
    provider_subscription_id: null,
    provider_checkout_session_id: null,
    current_period_start: null,
    card_expiry_notified_15d_at: null,
    card_expiry_notified_7d_at: null,
    renewal_notified_at: null,
    trial_starts_at: null,
    trial_ends_at: null,
    current_period_end: null,
    next_billing_date: null,
    grace_period_ends_at: null,
    last_payment_failed_at: null,
    last_payment_failure_reason: null,
    retry_attempts: 0,
    cancel_at_period_end: false,
    manage_payment_url: null,
    updated_at: nowIso,
  };
}

export interface PreapprovalGateway {
  /** Status do preapproval no Mercado Pago, ou null se não existe (404). */
  getStatus(preapprovalId: string): Promise<string | null>;
  cancel(preapprovalId: string): Promise<void>;
}

export type CancelOutcome = 'sem_preapproval' | 'ja_cancelado' | 'cancelado';

/**
 * Cancela o preapproval do Mercado Pago antes de conceder cortesia, para o personal isento nunca
 * ser cobrado. Erro do Mercado Pago propaga: quem chama NÃO deve trocar para cortesia nesse caso.
 */
export async function cancelPreapprovalIfActive(
  preapprovalId: string | null | undefined,
  gateway: PreapprovalGateway
): Promise<CancelOutcome> {
  const id = (preapprovalId ?? '').trim();
  if (!id) return 'sem_preapproval';
  const status = await gateway.getStatus(id);
  if (status === null) return 'sem_preapproval';
  if (status === 'cancelled') return 'ja_cancelado';
  await gateway.cancel(id);
  return 'cancelado';
}

export type AdminSubscriptionAction = 'cortesia' | 'cancelado' | 'inadimplente' | 'excluir';

export function parseAdminSubscriptionAction(raw: unknown): AdminSubscriptionAction | null {
  const value = raw === undefined || raw === null || raw === '' ? 'cortesia' : String(raw);
  return value === 'cortesia' || value === 'cancelado' || value === 'inadimplente' || value === 'excluir'
    ? value
    : null;
}

/**
 * Campos gravados quando o admin encerra a cobrança (cancelada ou inadimplente): sem próxima
 * cobrança nem carência. O preapproval já foi cancelado no MP antes de chegar aqui.
 */
export function stoppedSubscriptionPatch(
  status: 'cancelado' | 'inadimplente',
  nowIso: string
): Record<string, unknown> {
  return {
    status,
    next_billing_date: null,
    grace_period_ends_at: null,
    cancel_at_period_end: false,
    manage_payment_url: null,
    cancelled_at: status === 'cancelado' ? nowIso : null,
    updated_at: nowIso,
  };
}
