// FOC Forma — Edge Function: mercadopago-webhook (verify_jwt = false)
// Recebe notificações do Mercado Pago (Webhooks), valida a assinatura x-signature
// (HMAC-SHA256 com MP_WEBHOOK_SECRET) e sincroniza trainer_subscriptions / trainer_invoices.
// Tópicos: subscription_preapproval, subscription_authorized_payment, payment.
// Responde 200 após processar (inclusive para eventos ignorados); 500 apenas em erro real
// (para o Mercado Pago reenviar). PCI: nunca grava número completo do cartão nem CVV.
import { cancelledPreapprovalTransition } from '../_shared/billingRules.ts';
import { json } from '../_shared/cors.ts';
import {
  addDays,
  addMonths,
  env,
  GRACE_DAYS,
  MP_MANAGE_URL,
  timingSafeEqual,
  TRIAL_DAYS,
} from '../_shared/env.ts';
import { getAdminClient, logActivity } from '../_shared/supabase.ts';
import {
  cardBrandName,
  failureReasonPt,
  MercadoPagoError,
  mpFetch,
  type MpAuthorizedPayment,
  type MpPayment,
  type MpPreapproval,
} from '../_shared/mercadopago.ts';

/** Janela provisória entre a autorização sem trial e o 1º pagamento aprovado. */
const PROVISIONAL_ACCESS_DAYS = 2;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface SubRow {
  id: string;
  trainer_id: string;
  status: string;
  trial_starts_at: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  grace_period_ends_at: string | null;
  retry_attempts: number | null;
  provider_subscription_id: string | null;
  card_last4: string | null;
  card_exp_month: number | null;
  card_exp_year: number | null;
}

const SUB_COLUMNS =
  'id, trainer_id, status, trial_starts_at, trial_ends_at, current_period_end, grace_period_ends_at, retry_attempts, provider_subscription_id, card_last4, card_exp_month, card_exp_year';

// ----------------------------------------------------------------------------
// Assinatura x-signature
// ----------------------------------------------------------------------------
async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function isValidSignature(req: Request, dataId: string | null): Promise<boolean> {
  const secret = env('MP_WEBHOOK_SECRET');
  if (!secret) return false; // falha fechada
  const header = req.headers.get('x-signature') ?? '';
  const requestId = req.headers.get('x-request-id') ?? '';
  let ts = '';
  let v1 = '';
  for (const part of header.split(',')) {
    const [rawKey, ...rest] = part.split('=');
    const key = rawKey?.trim();
    const value = rest.join('=').trim();
    if (key === 'ts') ts = value;
    if (key === 'v1') v1 = value;
  }
  if (!ts || !v1) return false;

  // Template oficial: id:[data.id];request-id:[x-request-id];ts:[ts];  (partes ausentes são omitidas)
  let manifest = '';
  if (dataId) manifest += `id:${dataId};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${ts};`;

  const expected = await hmacSha256Hex(secret, manifest);
  return timingSafeEqual(expected, v1.toLowerCase());
}

function normalizeDataId(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const value = String(raw).trim();
  if (!value) return null;
  // IDs alfanuméricos devem ir em minúsculas no manifesto (documentação do Mercado Pago).
  return /^[0-9]+$/.test(value) ? value : value.toLowerCase();
}

// ----------------------------------------------------------------------------
// Helpers de banco
// ----------------------------------------------------------------------------
async function findSubscription(
  trainerId: string | null,
  preapprovalId: string | null
): Promise<SubRow | null> {
  const admin = getAdminClient();
  if (trainerId && UUID_RE.test(trainerId)) {
    const { data, error } = await admin
      .from('trainer_subscriptions')
      .select(SUB_COLUMNS)
      .eq('trainer_id', trainerId)
      .maybeSingle();
    if (error) throw new Error(`erro_busca_assinatura: ${error.message}`);
    if (data) return data as SubRow;
  }
  if (preapprovalId) {
    const { data, error } = await admin
      .from('trainer_subscriptions')
      .select(SUB_COLUMNS)
      .eq('provider_subscription_id', preapprovalId)
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`erro_busca_assinatura: ${error.message}`);
    if (data) return data as SubRow;
  }
  return null;
}

async function trainerExists(trainerId: string): Promise<boolean> {
  if (!UUID_RE.test(trainerId)) return false;
  const { data, error } = await getAdminClient()
    .from('profiles')
    .select('id')
    .eq('id', trainerId)
    .maybeSingle();
  if (error) throw new Error(`erro_busca_perfil: ${error.message}`);
  return Boolean(data);
}

async function updateSubscription(trainerId: string, patch: Record<string, unknown>): Promise<void> {
  const { error } = await getAdminClient()
    .from('trainer_subscriptions')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('trainer_id', trainerId);
  if (error) throw new Error(`erro_update_assinatura: ${error.message}`);
}

/** Garante que exista uma linha de assinatura para o personal (ex.: webhook antes do upsert do checkout). */
async function ensureSubscription(trainerId: string, preapprovalId: string | null): Promise<SubRow | null> {
  const existing = await findSubscription(trainerId, preapprovalId);
  if (existing) return existing;
  if (!(await trainerExists(trainerId))) return null;
  const { data, error } = await getAdminClient()
    .from('trainer_subscriptions')
    .upsert(
      {
        trainer_id: trainerId,
        status: 'pendente',
        provider: 'mercadopago',
        provider_subscription_id: preapprovalId,
        manage_payment_url: MP_MANAGE_URL,
      },
      { onConflict: 'trainer_id' }
    )
    .select(SUB_COLUMNS)
    .single();
  if (error) throw new Error(`erro_criar_assinatura: ${error.message}`);
  return data as SubRow;
}

// ----------------------------------------------------------------------------
// subscription_preapproval
// ----------------------------------------------------------------------------
async function handlePreapproval(preapprovalId: string): Promise<string> {
  const pre = await mpFetch<MpPreapproval>(`/preapproval/${encodeURIComponent(preapprovalId)}`);
  const trainerId = pre.external_reference ?? null;
  const sub = trainerId
    ? await ensureSubscription(trainerId, pre.id)
    : await findSubscription(null, pre.id);
  if (!sub) return 'preapproval_sem_personal';

  // Ignora eventos de uma preapproval antiga que já foi substituída por outra.
  if (sub.provider_subscription_id && sub.provider_subscription_id !== pre.id) {
    return 'preapproval_substituida';
  }

  const now = new Date();
  const nextPayment = pre.next_payment_date ? new Date(pre.next_payment_date).toISOString() : null;
  const patch: Record<string, unknown> = {
    provider: 'mercadopago',
    provider_subscription_id: pre.id,
    manage_payment_url: MP_MANAGE_URL,
  };
  if (nextPayment) patch.next_billing_date = nextPayment;
  if (pre.payer_id !== undefined && pre.payer_id !== null) patch.provider_customer_id = String(pre.payer_id);
  if (pre.auto_recurring?.transaction_amount) {
    patch.monthly_amount_cents = Math.round(pre.auto_recurring.transaction_amount * 100);
  }

  let newStatus = sub.status;
  let action = `Assinatura Mercado Pago atualizada (${pre.status})`;

  if (pre.status === 'authorized') {
    const periodStillValid =
      sub.status === 'ativo' &&
      Boolean(sub.current_period_end) &&
      new Date(sub.current_period_end).getTime() > now.getTime();
    const hasFreeTrial = Boolean(pre.auto_recurring?.free_trial);
    const trialStart = sub.trial_starts_at
      ? new Date(sub.trial_starts_at)
      : pre.date_created
        ? new Date(pre.date_created)
        : now;
    const trialEnd = sub.trial_ends_at ? new Date(sub.trial_ends_at) : addDays(trialStart, TRIAL_DAYS);

    if (periodStillValid || sub.status === 'em_carencia') {
      // Mantém: já ativo (pagamento processado) ou em carência aguardando nova tentativa.
      newStatus = sub.status;
    } else if (hasFreeTrial && trialEnd.getTime() > now.getTime()) {
      newStatus = 'trial';
      patch.trial_starts_at = trialStart.toISOString();
      patch.trial_ends_at = trialEnd.toISOString();
      if (!nextPayment) patch.next_billing_date = trialEnd.toISOString();
      action = 'Assinatura autorizada no Mercado Pago (trial de 7 dias iniciado)';
    } else if (!sub.current_period_end && !sub.trial_starts_at) {
      // Autorizada sem trial: o acesso só vale de fato após o pagamento aprovado
      // (subscription_authorized_payment define o período de 1 mês). Até lá, janela
      // provisória curta, concedida UMA única vez (só quando nunca houve período definido),
      // para que reentregas deste aviso não renovem acesso sem pagamento.
      newStatus = 'ativo';
      patch.current_period_end = addDays(now, PROVISIONAL_ACCESS_DAYS).toISOString();
      action = 'Assinatura autorizada no Mercado Pago (aguardando 1º pagamento)';
    } else {
      // Período anterior (provisório ou pago) já expirou sem novo pagamento aprovado.
      newStatus = 'pendente';
      action = 'Assinatura autorizada, aguardando pagamento aprovado';
    }
  } else if (pre.status === 'paused') {
    const graceEnd = sub.grace_period_ends_at ? new Date(sub.grace_period_ends_at) : addDays(now, GRACE_DAYS);
    if (!sub.grace_period_ends_at) patch.grace_period_ends_at = graceEnd.toISOString();
    newStatus = graceEnd.getTime() > now.getTime() ? 'em_carencia' : 'inadimplente';
    action = 'Assinatura pausada no Mercado Pago';
  } else if (pre.status === 'cancelled') {
    // Cancelar não tira o acesso já pago: mantém até o fim do período (ou do teste grátis) e
    // marca cancel_at_period_end; o billing-reminders vira 'cancelado' quando expirar.
    const transition = cancelledPreapprovalTransition(sub, now);
    newStatus = transition.status;
    patch.cancel_at_period_end = transition.cancelAtPeriodEnd;
    patch.next_billing_date = null;
    if (transition.status === 'cancelado') patch.cancelled_at = now.toISOString();
    action = transition.action;
  } else if (pre.status === 'pending') {
    // Checkout ainda não concluído: não rebaixa quem já está ativo/trial.
    if (!['ativo', 'trial', 'em_carencia', 'cortesia'].includes(sub.status)) newStatus = 'pendente';
  }

  // Cortesia (dono / concessão manual) nunca é alterada pelo webhook.
  if (sub.status === 'cortesia') newStatus = 'cortesia';
  patch.status = newStatus;

  await updateSubscription(sub.trainer_id, patch);
  if (newStatus !== sub.status || pre.status !== 'pending') {
    await logActivity(sub.trainer_id, 'pagamento', action, {
      preapproval_id: pre.id,
      mp_status: pre.status,
      status_anterior: sub.status,
      status_novo: newStatus,
    });
  }
  return `preapproval_${pre.status}`;
}

// ----------------------------------------------------------------------------
// Pagamento (authorized_payment ou payment)
// ----------------------------------------------------------------------------
function invoiceStatusFromPayment(status: string | undefined): 'aprovado' | 'pendente' | 'falhou' | 'estornado' {
  switch (status) {
    case 'approved':
    case 'authorized':
      return 'aprovado';
    case 'rejected':
    case 'cancelled':
      return 'falhou';
    case 'refunded':
    case 'charged_back':
      return 'estornado';
    default:
      return 'pendente';
  }
}

interface PaymentContext {
  sub: SubRow;
  providerPaymentId: string;
  payment: MpPayment | null;
  fallbackStatus?: string;
  fallbackStatusDetail?: string | null;
  fallbackAmount?: number;
  retryAttempt?: number;
  preapprovalId?: string | null;
}

async function applyPayment(ctx: PaymentContext): Promise<string> {
  const admin = getAdminClient();
  const { sub, payment } = ctx;
  const mpStatus = payment?.status ?? ctx.fallbackStatus;
  const invoiceStatus = invoiceStatusFromPayment(mpStatus);
  const statusDetail = payment?.status_detail ?? ctx.fallbackStatusDetail ?? null;
  const amount = payment?.transaction_amount ?? ctx.fallbackAmount ?? 0;
  const now = new Date();

  const { data: existingInvoice, error: invError } = await admin
    .from('trainer_invoices')
    .select('id, status')
    .eq('provider_payment_id', ctx.providerPaymentId)
    .maybeSingle();
  if (invError) throw new Error(`erro_busca_fatura: ${invError.message}`);
  const alreadySameStatus = existingInvoice?.status === invoiceStatus;

  // M17: reentrega de pagamento já aprovado não estende o período de novo (a busca do pagamento
  // pode falhar e cair em "agora + 1 mês" a cada entrega)
  if (existingInvoice?.status === 'aprovado' && invoiceStatus === 'aprovado') {
    return 'pagamento_aprovado_repetido';
  }

  // Metadados PCI-safe do cartão (somente bandeira, 4 últimos dígitos e validade).
  const last4Raw = payment?.card?.last_four_digits ?? null;
  const last4 = last4Raw && /^\d{4}$/.test(last4Raw) ? last4Raw : null;
  const expMonth = payment?.card?.expiration_month ?? null;
  const expYear = payment?.card?.expiration_year ?? null;
  const brand = cardBrandName(payment?.payment_method_id);
  const paidAt = payment?.date_approved ? new Date(payment.date_approved) : now;
  const periodStart = invoiceStatus === 'aprovado' ? paidAt : null;
  const periodEnd = periodStart ? addMonths(periodStart, 1) : null;

  const invoice: Record<string, unknown> = {
    trainer_id: sub.trainer_id,
    subscription_id: sub.id,
    provider: 'mercadopago',
    provider_payment_id: ctx.providerPaymentId,
    amount_cents: Math.max(0, Math.round(amount * 100)),
    currency: (payment?.currency_id ?? 'BRL').toLowerCase(),
    status: invoiceStatus,
    payment_method: payment?.payment_type_id ?? payment?.payment_method_id ?? null,
    card_brand: brand,
    card_last4: last4,
    failure_reason: invoiceStatus === 'falhou' ? failureReasonPt(statusDetail) : null,
    paid_at: invoiceStatus === 'aprovado' ? paidAt.toISOString() : null,
    billing_period_start: periodStart?.toISOString() ?? null,
    billing_period_end: periodEnd?.toISOString() ?? null,
  };
  const { error: upsertError } = await admin
    .from('trainer_invoices')
    .upsert(invoice, { onConflict: 'provider_payment_id' });
  if (upsertError) throw new Error(`erro_upsert_fatura: ${upsertError.message}`);

  const patch: Record<string, unknown> = {};
  if (last4) {
    const cardChanged =
      sub.card_last4 !== last4 || sub.card_exp_month !== expMonth || sub.card_exp_year !== expYear;
    patch.card_brand = brand;
    patch.card_last4 = last4;
    if (expMonth && expMonth >= 1 && expMonth <= 12) patch.card_exp_month = expMonth;
    if (expYear && expYear >= 2024 && expYear <= 2100) patch.card_exp_year = expYear;
    if (cardChanged) {
      // Cartão novo: reinicia os avisos de vencimento.
      patch.card_expiry_notified_15d_at = null;
      patch.card_expiry_notified_7d_at = null;
    }
  }
  if (payment?.payer?.id) patch.provider_customer_id = String(payment.payer.id);

  if (sub.status === 'cortesia') {
    if (Object.keys(patch).length) await updateSubscription(sub.trainer_id, patch);
    return `pagamento_${invoiceStatus}_cortesia`;
  }

  if (invoiceStatus === 'aprovado') {
    patch.status = 'ativo';
    patch.current_period_start = periodStart!.toISOString();
    patch.current_period_end = periodEnd!.toISOString();
    patch.grace_period_ends_at = null;
    patch.retry_attempts = 0;
    patch.last_payment_failure_reason = null;
    if (!sub.current_period_end || new Date(sub.current_period_end) < periodEnd!) {
      patch.next_billing_date = periodEnd!.toISOString();
    }
    // Usa a data oficial do Mercado Pago quando disponível.
    const preId = ctx.preapprovalId ?? sub.provider_subscription_id;
    if (preId) {
      try {
        const pre = await mpFetch<MpPreapproval>(`/preapproval/${encodeURIComponent(preId)}`);
        if (pre.next_payment_date) patch.next_billing_date = new Date(pre.next_payment_date).toISOString();
      } catch {
        // mantém a data calculada (+1 mês)
      }
    }
    await updateSubscription(sub.trainer_id, patch);
    if (!alreadySameStatus) {
      await logActivity(sub.trainer_id, 'pagamento', 'Mensalidade da assinatura aprovada', {
        provider_payment_id: ctx.providerPaymentId,
        amount,
        card_brand: brand,
        card_last4: last4,
      });
    }
    return 'pagamento_aprovado';
  }

  if (invoiceStatus === 'falhou') {
    const reason = failureReasonPt(statusDetail);
    patch.last_payment_failed_at = now.toISOString();
    patch.last_payment_failure_reason = reason;
    if (!sub.grace_period_ends_at) patch.grace_period_ends_at = addDays(now, GRACE_DAYS).toISOString();
    const currentRetries = sub.retry_attempts ?? 0;
    if (typeof ctx.retryAttempt === 'number') {
      patch.retry_attempts = Math.max(currentRetries, ctx.retryAttempt);
    } else if (!alreadySameStatus) {
      patch.retry_attempts = currentRetries + 1;
    }
    const graceEnd = new Date((patch.grace_period_ends_at as string) ?? sub.grace_period_ends_at!);
    patch.status = graceEnd.getTime() > now.getTime() ? 'em_carencia' : 'inadimplente';
    await updateSubscription(sub.trainer_id, patch);
    if (!alreadySameStatus) {
      await logActivity(sub.trainer_id, 'pagamento', 'Cobrança da assinatura recusada (carência de 7 dias)', {
        provider_payment_id: ctx.providerPaymentId,
        failure_reason: reason,
        status_detail: statusDetail,
      });
    }
    return 'pagamento_falhou';
  }

  if (invoiceStatus === 'estornado' && !alreadySameStatus) {
    await logActivity(sub.trainer_id, 'pagamento', 'Mensalidade da assinatura estornada', {
      provider_payment_id: ctx.providerPaymentId,
    });
  }
  if (Object.keys(patch).length) await updateSubscription(sub.trainer_id, patch);
  return `pagamento_${invoiceStatus}`;
}

async function fetchPaymentSafe(paymentId: string): Promise<MpPayment | null> {
  try {
    return await mpFetch<MpPayment>(`/v1/payments/${encodeURIComponent(paymentId)}`);
  } catch (err) {
    if (err instanceof MercadoPagoError && err.status === 404) return null;
    throw err;
  }
}

async function handleAuthorizedPayment(authorizedPaymentId: string): Promise<string> {
  const ap = await mpFetch<MpAuthorizedPayment>(
    `/authorized_payments/${encodeURIComponent(authorizedPaymentId)}`
  );
  const preapprovalId = ap.preapproval_id ?? null;
  let trainerId = ap.external_reference ?? null;
  if (!trainerId && preapprovalId) {
    const pre = await mpFetch<MpPreapproval>(`/preapproval/${encodeURIComponent(preapprovalId)}`);
    trainerId = pre.external_reference ?? null;
  }
  const sub = trainerId
    ? await ensureSubscription(trainerId, preapprovalId)
    : await findSubscription(null, preapprovalId);
  if (!sub) return 'authorized_payment_sem_personal';

  const paymentId = ap.payment?.id ? String(ap.payment.id) : null;
  if (!paymentId) {
    // Ainda agendado (scheduled) sem tentativa de cobrança.
    if (ap.status === 'scheduled' || !ap.payment) return 'authorized_payment_agendado';
  }
  const payment = paymentId ? await fetchPaymentSafe(paymentId) : null;

  return applyPayment({
    sub,
    providerPaymentId: paymentId ?? `ap_${ap.id}`,
    payment,
    fallbackStatus: ap.payment?.status,
    fallbackStatusDetail: ap.payment?.status_detail ?? ap.rejection_code ?? null,
    fallbackAmount: ap.transaction_amount,
    retryAttempt: typeof ap.retry_attempt === 'number' ? ap.retry_attempt : undefined,
    preapprovalId,
  });
}

async function handlePayment(paymentId: string): Promise<string> {
  const payment = await fetchPaymentSafe(paymentId);
  if (!payment) return 'payment_nao_encontrado';
  const subscriptionId = payment.point_of_interaction?.transaction_data?.subscription_id ?? null;
  const trainerId = payment.external_reference ?? null;
  // Só processa pagamentos ligados a uma assinatura de personal existente.
  let sub = await findSubscription(trainerId, subscriptionId);
  // M24: cobrança recorrente nem sempre traz a assinatura: tenta pela fatura já registrada
  if (!sub) {
    const { data: inv } = await getAdminClient()
      .from('trainer_invoices')
      .select('trainer_id')
      .eq('provider_payment_id', String(payment.id))
      .maybeSingle();
    if (inv?.trainer_id) sub = await findSubscription(inv.trainer_id, null);
  }
  if (!sub) {
    // Só alerta quando parece ser do FOC Forma (a conta MP pode ter outras vendas)
    const looksOurs =
      Boolean(trainerId) ||
      Boolean(subscriptionId) ||
      /foc forma/i.test(String((payment as { description?: string }).description ?? ''));
    if (looksOurs) {
      await logActivity(null, 'erro', 'Pagamento do Mercado Pago sem assinatura vinculada', {
        payment_id: String(payment.id),
        status: payment.status ?? null,
        external_reference: trainerId,
        subscription_id: subscriptionId,
      });
    }
    return 'payment_ignorado';
  }
  return applyPayment({
    sub,
    providerPaymentId: String(payment.id),
    payment,
    preapprovalId: subscriptionId,
  });
}

// ----------------------------------------------------------------------------
// Handler
// ----------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: true }, 200);

  const url = new URL(req.url);
  const rawBody = await req.text();
  let body: Record<string, unknown> = {};
  try {
    body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
  } catch {
    body = {};
  }

  const bodyData = (body.data ?? {}) as { id?: unknown };
  const dataId = normalizeDataId(url.searchParams.get('data.id') ?? bodyData.id ?? url.searchParams.get('id'));
  const topic = String(body.type ?? url.searchParams.get('type') ?? body.topic ?? url.searchParams.get('topic') ?? '');

  if (!(await isValidSignature(req, dataId))) {
    console.warn('[mercadopago-webhook] assinatura invalida', { topic });
    return json({ error: 'assinatura_invalida' }, 401);
  }
  if (!dataId) return json({ ok: true, ignored: 'sem_data_id' });

  try {
    let result: string;
    switch (topic) {
      case 'subscription_preapproval':
      case 'preapproval':
        result = await handlePreapproval(dataId);
        break;
      case 'subscription_authorized_payment':
      case 'authorized_payment':
        result = await handleAuthorizedPayment(dataId);
        break;
      case 'payment':
        result = await handlePayment(dataId);
        break;
      default:
        result = 'topico_ignorado';
    }
    console.log('[mercadopago-webhook] processado', { topic, result });
    return json({ ok: true, result });
  } catch (err) {
    // 404 no Mercado Pago (ex.: notificação de teste com id fictício) não deve gerar reenvio infinito.
    if (err instanceof MercadoPagoError && err.status === 404) {
      return json({ ok: true, ignored: 'recurso_nao_encontrado' });
    }
    const message = err instanceof Error ? err.message : 'erro_desconhecido';
    console.error('[mercadopago-webhook] erro', { topic, message });
    await logActivity(null, 'erro', 'Falha ao processar webhook do Mercado Pago', { topic, data_id: dataId, message });
    return json({ error: 'erro_processamento' }, 500);
  }
});
