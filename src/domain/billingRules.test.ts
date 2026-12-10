import { describe, expect, it } from 'vitest';
import { cancelledPreapprovalTransition } from '../../supabase/functions/_shared/billingRules.ts';
import {
  parseAdminSubscriptionAction,
  stoppedSubscriptionPatch,
} from '../../supabase/functions/_shared/courtesy.ts';

const now = new Date('2026-12-10T12:00:00Z');

describe('A1 — cancelamento no Mercado Pago mantém o acesso já pago', () => {
  it('ativo com período vigente continua ativo até o fim, com cancel_at_period_end', () => {
    const t = cancelledPreapprovalTransition(
      { status: 'ativo', current_period_end: '2026-12-25T00:00:00Z', trial_ends_at: null },
      now
    );
    expect(t).toMatchObject({ status: 'ativo', cancelAtPeriodEnd: true });
  });

  it('teste grátis vigente continua até o fim do teste', () => {
    const t = cancelledPreapprovalTransition(
      { status: 'trial', current_period_end: null, trial_ends_at: '2026-12-14T00:00:00Z' },
      now
    );
    expect(t).toMatchObject({ status: 'trial', cancelAtPeriodEnd: true });
  });

  it('sem período vigente vira cancelado na hora', () => {
    for (const sub of [
      { status: 'ativo', current_period_end: '2026-12-01T00:00:00Z', trial_ends_at: null },
      { status: 'pendente', current_period_end: null, trial_ends_at: null },
      { status: 'em_carencia', current_period_end: '2026-12-01T00:00:00Z', trial_ends_at: null },
    ]) {
      expect(cancelledPreapprovalTransition(sub, now)).toMatchObject({
        status: 'cancelado',
        cancelAtPeriodEnd: false,
      });
    }
  });
});

describe('A2 — ações do admin na assinatura', () => {
  it('aceita só ações conhecidas (vazio = cortesia, compatível)', () => {
    expect(parseAdminSubscriptionAction(undefined)).toBe('cortesia');
    expect(parseAdminSubscriptionAction('cancelado')).toBe('cancelado');
    expect(parseAdminSubscriptionAction('excluir')).toBe('excluir');
    expect(parseAdminSubscriptionAction('ativo')).toBeNull();
  });

  it('cancelar/inadimplente encerram cobrança futura', () => {
    expect(stoppedSubscriptionPatch('cancelado', 'x')).toMatchObject({
      status: 'cancelado',
      next_billing_date: null,
      grace_period_ends_at: null,
      cancel_at_period_end: false,
    });
  });
});
