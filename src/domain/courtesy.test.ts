import { describe, expect, it, vi } from 'vitest';
import {
  cancelPreapprovalIfActive,
  courtesySubscriptionPatch,
  type PreapprovalGateway,
} from '../../supabase/functions/_shared/courtesy.ts';

function gateway(status: string | null, failCancel = false) {
  const g: PreapprovalGateway = {
    getStatus: vi.fn(async () => status),
    cancel: vi.fn(async () => {
      if (failCancel) throw new Error('mp_500');
    }),
  };
  return g;
}

describe('Cortesia — cancelamento do preapproval no Mercado Pago', () => {
  it('personal com preapproval ativo: cancela no MP antes de virar cortesia', async () => {
    const g = gateway('authorized');
    await expect(cancelPreapprovalIfActive('pre_123', g)).resolves.toBe('cancelado');
    expect(g.cancel).toHaveBeenCalledWith('pre_123');
  });

  it('sem preapproval: só troca o status, sem chamar o MP', async () => {
    const g = gateway('authorized');
    await expect(cancelPreapprovalIfActive(null, g)).resolves.toBe('sem_preapproval');
    expect(g.getStatus).not.toHaveBeenCalled();
    expect(g.cancel).not.toHaveBeenCalled();
  });

  it('preapproval inexistente (404) ou já cancelado não chama cancelamento', async () => {
    const missing = gateway(null);
    await expect(cancelPreapprovalIfActive('pre_x', missing)).resolves.toBe('sem_preapproval');
    const cancelled = gateway('cancelled');
    await expect(cancelPreapprovalIfActive('pre_y', cancelled)).resolves.toBe('ja_cancelado');
    expect(missing.cancel).not.toHaveBeenCalled();
    expect(cancelled.cancel).not.toHaveBeenCalled();
  });

  it('falha no MP propaga (a função não grava cortesia com cobrança ativa)', async () => {
    await expect(cancelPreapprovalIfActive('pre_z', gateway('authorized', true))).rejects.toThrow(
      'mp_500'
    );
  });

  it('assinatura cortesia: plano cortesia_admin, R$ 0 e sem prazos de cobrança', () => {
    const patch = courtesySubscriptionPatch('2026-12-09T00:00:00.000Z');
    expect(patch).toMatchObject({
      status: 'cortesia',
      plan_code: 'cortesia_admin',
      monthly_amount_cents: 0,
      trial_ends_at: null,
      next_billing_date: null,
      grace_period_ends_at: null,
    });
  });
});
