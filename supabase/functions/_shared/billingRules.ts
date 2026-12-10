// Regras puras de cobrança (sem Deno), testadas no Vitest (src/domain/billingRules.test.ts).

export interface CancelTransition {
  status: 'ativo' | 'trial' | 'cancelado';
  cancelAtPeriodEnd: boolean;
  action: string;
}

/**
 * Preapproval cancelado no Mercado Pago: quem já pagou (ou está no teste grátis) mantém o acesso
 * até o fim do período, com cancel_at_period_end; o billing-reminders encerra quando vencer.
 */
export function cancelledPreapprovalTransition(
  sub: { status: string; current_period_end: string | null; trial_ends_at: string | null },
  now: Date
): CancelTransition {
  const periodEnd = sub.current_period_end ? new Date(sub.current_period_end).getTime() : 0;
  const trialEnd = sub.trial_ends_at ? new Date(sub.trial_ends_at).getTime() : 0;
  if (sub.status === 'ativo' && periodEnd > now.getTime()) {
    return {
      status: 'ativo',
      cancelAtPeriodEnd: true,
      action: 'Assinatura cancelada no Mercado Pago (acesso até o fim do período pago)',
    };
  }
  if (sub.status === 'trial' && trialEnd > now.getTime()) {
    return {
      status: 'trial',
      cancelAtPeriodEnd: true,
      action: 'Assinatura cancelada no Mercado Pago (acesso até o fim do teste grátis)',
    };
  }
  return { status: 'cancelado', cancelAtPeriodEnd: false, action: 'Assinatura cancelada no Mercado Pago' };
}
