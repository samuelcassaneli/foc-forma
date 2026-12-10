/**
 * Configuração comercial do plano B2B do Personal Trainer (FOC Forma).
 *
 * Decisões do Samuel (09/dez/2026):
 * - Preço aprovado: R$ 39,90/mês, alunos ilimitados.
 * - 7 dias grátis para testar (libera o app completo; depois, sem assinatura ativa, o paywall bloqueia).
 * - Provedor de pagamento: MERCADO PAGO (assinatura recorrente / preapproval).
 *
 * O preço exibido no frontend é apenas informativo: a cobrança real é definida no servidor
 * (Edge Function create-mp-subscription, variável MP_PLAN_AMOUNT). NENHUM segredo mora aqui.
 */
export const TRIAL_DAYS = 7;
export const DUNNING_GRACE_DAYS = 7;
/** Preço de referência do concorrente (nunca nomeado na interface). */
export const COMPETITOR_REFERENCE_PRICE_CENTS = 4990;

const DEFAULT_MONTHLY_PRICE_CENTS = 3990;

function parsePriceCents(): number {
  const raw = (import.meta.env.VITE_PLAN_MONTHLY_PRICE_CENTS || '').trim();
  if (!raw) return DEFAULT_MONTHLY_PRICE_CENTS;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : DEFAULT_MONTHLY_PRICE_CENTS;
}

const monthlyPriceCents = parsePriceCents();

export const BILLING_CONFIG = {
  planCode: 'personal_ilimitado',
  planName: import.meta.env.VITE_PLAN_NAME?.trim() || 'FOC Forma Personal · Alunos Ilimitados',
  monthlyPriceCents,
  trialDays: TRIAL_DAYS,
  graceDays: DUNNING_GRACE_DAYS,
  provider: 'mercadopago' as const,
  /** Chave pública do Mercado Pago (APP_USR-...). É pública por definição; o Access Token NUNCA entra aqui. */
  mercadoPagoPublicKey: (import.meta.env.VITE_MERCADOPAGO_PUBLIC_KEY || '').trim(),
  /** Nome da Edge Function que cria a assinatura (preapproval) no Mercado Pago. */
  checkoutFunction: (import.meta.env.VITE_MP_CHECKOUT_FUNCTION || 'create-mp-subscription').trim(),
  /** Link seguro do Mercado Pago para o cliente gerenciar assinatura e trocar o cartão. */
  managePaymentFallbackUrl: 'https://www.mercadopago.com.br/subscriptions',
  supportWhatsApp: (import.meta.env.VITE_BILLING_SUPPORT_WHATSAPP || '').trim(),
  /** Quanto o FOC Forma custa a menos que a referência do mercado (R$ 49,90). */
  savingsVsCompetitorCents: Math.max(0, COMPETITOR_REFERENCE_PRICE_CENTS - monthlyPriceCents),
};

export function formatBrlFromCents(cents: number): string {
  // Sempre "R$ 0,00" (espaço não separável), igual em todos os navegadores
  return (cents / 100)
    .toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    .replace(/^R\$\s*/, 'R$\u00a0');
}
