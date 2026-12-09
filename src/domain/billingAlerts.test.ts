import { describe, expect, it } from 'vitest';
import { computeBillingAlerts } from './billingAlerts';

describe('computeBillingAlerts (lembretes de cartão, dunning e trial 7d)', () => {
  const now = new Date('2026-12-20T12:00:00Z');

  it('não gera alertas para conta do dono isenta', () => {
    const alerts = computeBillingAlerts(
      {
        isExempt: true,
        hasAccess: true,
        status: 'cortesia',
        planCode: 'owner_exempt',
        monthlyAmountCents: 0,
      },
      now
    );
    expect(alerts).toHaveLength(0);
  });

  it('gera alerta de cartão expirando em 15 dias e dunning durante carência de 7 dias', () => {
    const alerts = computeBillingAlerts(
      {
        isExempt: false,
        hasAccess: true,
        status: 'em_carencia',
        planCode: 'personal_ilimitado',
        monthlyAmountCents: 3990,
        gracePeriodEndsAt: '2026-12-25T12:00:00Z',
        lastPaymentFailureReason: 'Saldo insuficiente',
        cardBrand: 'Visa',
        cardLast4: '4242',
        cardExpMonth: 12,
        cardExpYear: 2026,
      },
      now
    );
    expect(alerts.some((a) => a.id === 'dunning-grace' && a.tone === 'danger')).toBe(true);
    expect(alerts.some((a) => a.id === 'card-exp-15d' && a.message.includes('Mercado Pago'))).toBe(
      true
    );
  });

  it('gera contagem regressiva para o trial de 7 dias', () => {
    const alerts = computeBillingAlerts(
      {
        isExempt: false,
        hasAccess: true,
        status: 'trial',
        planCode: 'personal_ilimitado',
        monthlyAmountCents: 3990,
        trialEndsAt: '2026-12-22T12:00:00Z',
      },
      now
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0].id).toBe('trial-countdown');
    expect(alerts[0].tone).toBe('warning');
  });
});
