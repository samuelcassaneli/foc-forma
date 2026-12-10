import { env } from './env.ts';

const MP_API = 'https://api.mercadopago.com';

export class MercadoPagoError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Corpo da resposta de erro do MP (message, error, cause[]). Nunca contém o token. */
    public body: unknown = null
  ) {
    super(message);
  }
}

/** Texto das causas do erro do MP (cause[].code/description), em minúsculas, para checagens. */
export function mpErrorCauses(err: MercadoPagoError): string {
  const body = err.body as { message?: unknown; cause?: unknown } | null;
  const causes = Array.isArray(body?.cause) ? body.cause : body?.cause ? [body.cause] : [];
  const parts = causes.map((c) => {
    const item = c as { code?: unknown; description?: unknown };
    return `${item?.code ?? ''} ${item?.description ?? ''}`;
  });
  return [String(body?.message ?? ''), ...parts].join(' | ').toLowerCase();
}

/** O MP recusou porque o pagador é a mesma conta que recebe (vendedor). */
export function isSamePayerCollectorError(err: MercadoPagoError): boolean {
  const text = mpErrorCauses(err);
  return (
    /payer.{0,40}collector|collector.{0,40}payer/.test(text) ||
    /pagador.{0,40}(vendedor|recebedor|cobrador)/.test(text) ||
    text.includes('same user')
  );
}

export function isMercadoPagoConfigured(): boolean {
  return Boolean(env('MP_ACCESS_TOKEN'));
}

/** Tipo da credencial pelo prefixo (TEST- ou APP_USR-). Só o tipo, nunca o valor. */
export function mpCredentialKind(): 'teste' | 'producao' | 'desconhecida' {
  const token = env('MP_ACCESS_TOKEN');
  if (token.startsWith('TEST-')) return 'teste';
  if (token.startsWith('APP_USR-')) return 'producao';
  return 'desconhecida';
}

/**
 * Identidade de e-mail para comparar pagador e recebedor: minúsculas, sem o sufixo +tag e,
 * no Gmail, sem pontos (o Gmail entrega a.b+x@gmail.com na mesma caixa de ab@gmail.com).
 */
export function emailIdentity(email: string | null | undefined): string {
  const clean = (email ?? '').trim().toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at <= 0) return clean;
  let local = clean.slice(0, at).split('+')[0];
  let domain = clean.slice(at + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  return `${local}@${domain}`;
}

export function isSameEmailIdentity(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = emailIdentity(a);
  return Boolean(x) && x === emailIdentity(b);
}

export interface MpCollectorAccount {
  id: number | string | null;
  email: string | null;
  site_id: string | null;
}

let collectorCache: MpCollectorAccount | null = null;

/** Conta do Mercado Pago dona do token (o recebedor). Guardada enquanto a instância vive. */
export async function getCollectorAccount(): Promise<MpCollectorAccount> {
  if (collectorCache) return collectorCache;
  const me = await mpFetch<{ id?: number | string; email?: string; site_id?: string }>('/users/me');
  collectorCache = { id: me?.id ?? null, email: me?.email ?? null, site_id: me?.site_id ?? null };
  return collectorCache;
}

/** E-mail mascarado para log (ab***@gmail.com). */
export function maskEmail(email: string | null | undefined): string {
  const clean = (email ?? '').trim();
  const at = clean.lastIndexOf('@');
  if (at <= 0) return '***';
  return `${clean.slice(0, Math.min(2, at))}***${clean.slice(at)}`;
}

/** Chamada autenticada à API do Mercado Pago. Nunca loga o token. */
export async function mpFetch<T = Record<string, unknown>>(
  path: string,
  init: { method?: string; body?: unknown; idempotencyKey?: string } = {}
): Promise<T> {
  const token = env('MP_ACCESS_TOKEN');
  if (!token) throw new MercadoPagoError(503, 'mercadopago_nao_configurado');

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  if (init.idempotencyKey) headers['X-Idempotency-Key'] = init.idempotencyKey;

  const res = await fetch(`${MP_API}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    // Corpo completo do erro (inclui cause[], que diz o campo recusado). Só a resposta do MP:
    // headers e token da requisição nunca entram no log.
    console.error(
      '[mercadopago] erro',
      JSON.stringify({
        method: init.method ?? 'GET',
        path: path.split('?')[0],
        status: res.status,
        body: data ?? text.slice(0, 2000),
      })
    );
    const msg =
      (data as { message?: string; error?: string } | null)?.message ??
      (data as { error?: string } | null)?.error ??
      `http_${res.status}`;
    throw new MercadoPagoError(res.status, `mp_${res.status}: ${msg}`, data ?? text.slice(0, 2000));
  }
  return data as T;
}

export interface MpPreapproval {
  id: string;
  status: 'pending' | 'authorized' | 'paused' | 'cancelled' | string;
  external_reference?: string | null;
  payer_id?: number | string | null;
  payer_email?: string | null;
  init_point?: string;
  date_created?: string;
  last_modified?: string;
  next_payment_date?: string | null;
  auto_recurring?: {
    frequency?: number;
    frequency_type?: string;
    transaction_amount?: number;
    currency_id?: string;
    start_date?: string;
    end_date?: string;
    free_trial?: { frequency?: number; frequency_type?: string; first_invoice_offset?: number } | null;
  };
}

export interface MpAuthorizedPayment {
  id: number | string;
  preapproval_id?: string;
  external_reference?: string | null;
  status?: string; // scheduled | processed | recycling | cancelled
  transaction_amount?: number;
  currency_id?: string;
  date_created?: string;
  debit_date?: string;
  next_retry_date?: string | null;
  retry_attempt?: number;
  rejection_code?: string | null;
  payment?: { id?: number | string | null; status?: string; status_detail?: string } | null;
}

export interface MpPayment {
  id: number | string;
  status: string; // approved | rejected | pending | in_process | cancelled | refunded | charged_back
  status_detail?: string;
  external_reference?: string | null;
  transaction_amount?: number;
  currency_id?: string;
  payment_method_id?: string;
  payment_type_id?: string;
  date_approved?: string | null;
  date_created?: string;
  metadata?: Record<string, unknown> | null;
  payer?: { id?: string | number | null; email?: string | null } | null;
  card?: {
    last_four_digits?: string | null;
    expiration_month?: number | null;
    expiration_year?: number | null;
  } | null;
  point_of_interaction?: { type?: string; transaction_data?: { subscription_id?: string } } | null;
}

const BRAND_NAMES: Record<string, string> = {
  visa: 'Visa',
  debvisa: 'Visa Débito',
  master: 'Mastercard',
  debmaster: 'Mastercard Débito',
  amex: 'American Express',
  elo: 'Elo',
  debelo: 'Elo Débito',
  hipercard: 'Hipercard',
  diners: 'Diners',
  cabal: 'Cabal',
};

export function cardBrandName(paymentMethodId?: string | null): string | null {
  if (!paymentMethodId) return null;
  const key = paymentMethodId.toLowerCase();
  return BRAND_NAMES[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

/** Motivos de recusa comuns (status_detail) em pt-BR. */
export function failureReasonPt(detail?: string | null): string {
  const map: Record<string, string> = {
    cc_rejected_insufficient_amount: 'Saldo ou limite insuficiente',
    cc_rejected_bad_filled_date: 'Data de validade incorreta',
    cc_rejected_bad_filled_security_code: 'Código de segurança incorreto',
    cc_rejected_bad_filled_card_number: 'Número do cartão incorreto',
    cc_rejected_bad_filled_other: 'Dados do cartão incorretos',
    cc_rejected_call_for_authorize: 'Pagamento precisa ser autorizado junto ao banco',
    cc_rejected_card_disabled: 'Cartão desativado',
    cc_rejected_card_error: 'Erro no cartão',
    cc_rejected_duplicated_payment: 'Pagamento duplicado',
    cc_rejected_high_risk: 'Pagamento recusado por segurança',
    cc_rejected_max_attempts: 'Limite de tentativas atingido',
    cc_rejected_blacklist: 'Pagamento recusado',
    cc_rejected_other_reason: 'Recusado pelo banco emissor',
    expired_card: 'Cartão vencido',
  };
  if (!detail) return 'Pagamento recusado';
  return map[detail] ?? `Pagamento recusado (${detail})`;
}
