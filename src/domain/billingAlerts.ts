import type { TrainerSubscriptionAccess } from '../types/domain';

export interface BillingAlert {
  id: string;
  tone: 'danger' | 'warning' | 'brand';
  title: string;
  message: string;
  ctaLabel: string;
}

/**
 * Calcula alertas in-app de vencimento de cartão (15 e 7 dias antes),
 * período de carência após falha de pagamento (dunning), fim do trial de 7 dias
 * e proximidade de renovação da assinatura.
 */
export function computeBillingAlerts(
  access: TrainerSubscriptionAccess | null | undefined,
  now = new Date()
): BillingAlert[] {
  if (!access || access.isExempt || access.offlineUnknown || access.status === 'cortesia') return [];
  const alerts: BillingAlert[] = [];

  // 1. Falha de pagamento — Período de carência (dunning)
  if (access.status === 'em_carencia' && access.gracePeriodEndsAt) {
    const graceEnd = new Date(access.gracePeriodEndsAt);
    const daysLeft = Math.max(0, Math.ceil((graceEnd.getTime() - now.getTime()) / 86_400_000));
    alerts.push({
      id: 'dunning-grace',
      tone: 'danger',
      title: `Falha no pagamento — ${daysLeft} dia(s) de carência restantes`,
      message: `${
        access.lastPaymentFailureReason
          ? `Motivo informado: ${access.lastPaymentFailureReason}. `
          : ''
      }Atualize seu cartão no Mercado Pago para evitar o bloqueio do painel. Nova tentativa automática agendada.`,
      ctaLabel: 'Atualizar cartão agora',
    });
  }

  // 2. Cartão perto de expirar (15 dias e 7 dias antes do fim do mês de validade)
  if (access.cardExpMonth && access.cardExpYear) {
    // Último instante do mês de expiração do cartão
    const expEnd = new Date(access.cardExpYear, access.cardExpMonth, 0, 23, 59, 59);
    const daysUntilCardExp = Math.ceil((expEnd.getTime() - now.getTime()) / 86_400_000);
    if (daysUntilCardExp <= 15) {
      const cardDesc = access.cardLast4 ? `final ${access.cardLast4}` : 'cadastrado';
      alerts.push({
        id: daysUntilCardExp <= 7 ? 'card-exp-7d' : 'card-exp-15d',
        tone: daysUntilCardExp <= 7 ? 'danger' : 'warning',
        title:
          daysUntilCardExp <= 0
            ? `Cartão ${cardDesc} expirado`
            : `Seu cartão ${cardDesc} vence em ${daysUntilCardExp} dia(s)`,
        message:
          'Troque o cartão com segurança pelo Mercado Pago para evitar falhas na próxima renovação.',
        ctaLabel: 'Trocar cartão',
      });
    }
  }

  // 3. Trial de 7 dias ativo
  if (access.status === 'trial' && access.trialEndsAt) {
    const trialEnd = new Date(access.trialEndsAt);
    const daysLeft = Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / 86_400_000));
    alerts.push({
      id: 'trial-countdown',
      tone: daysLeft <= 2 ? 'warning' : 'brand',
      title:
        daysLeft <= 1
          ? 'Seu período grátis de 7 dias termina hoje'
          : `Teste grátis ativo — restam ${daysLeft} dia(s)`,
      message:
        'Ative sua assinatura mensal de R$ 39,90/mês pelo Mercado Pago (alunos ilimitados) para manter o acesso sem interrupções.',
      ctaLabel: 'Ativar assinatura',
    });
  }

  // 4. Lembrete de renovação próxima (5 dias antes)
  const renewalIso = access.nextBillingDate || access.currentPeriodEnd;
  if (access.status === 'ativo' && renewalIso) {
    const renewDate = new Date(renewalIso);
    const daysToRenew = Math.ceil((renewDate.getTime() - now.getTime()) / 86_400_000);
    if (daysToRenew >= 0 && daysToRenew <= 5) {
      alerts.push({
        id: 'renewal-soon',
        tone: 'brand',
        title:
          daysToRenew === 0
            ? 'Sua assinatura renova hoje'
            : `Sua assinatura renova em ${daysToRenew} dia(s)`,
        message: 'Mantenha seu método de pagamento atualizado no Mercado Pago.',
        ctaLabel: 'Ver assinatura',
      });
    }
  }

  return alerts;
}
