// Leitura centralizada de variáveis de ambiente (Secrets das Edge Functions).
// Nunca logar os valores retornados por estas funções.

export function env(name: string): string {
  return (Deno.env.get(name) ?? '').trim();
}

export function appPublicUrl(): string {
  return (env('APP_PUBLIC_URL') || 'https://focforma.focsmart.com.br').replace(/\/+$/, '');
}

/** Base do PWA (hoje `/app`). */
export function appBasePath(): string {
  const raw = env('APP_BASE_PATH') || '/app';
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`;
  return withSlash === '/' ? '' : withSlash.replace(/\/+$/, '');
}

/** URL absoluta dentro do app, ex.: appUrl('/personal/assinatura'). */
export function appUrl(route: string): string {
  const clean = route.startsWith('/') ? route : `/${route}`;
  return `${appPublicUrl()}${appBasePath()}${clean}`;
}

/** Valor mensal do plano em reais (ex.: 39.90). */
export function planAmount(): number {
  const raw = env('MP_PLAN_AMOUNT') || '39.90';
  const value = Number(raw.replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 39.9;
}

export const TRIAL_DAYS = 7;
export const GRACE_DAYS = 7;
export const PLAN_CODE = 'personal_ilimitado';
// Só ASCII: o reason aparece no checkout e na fatura do MP.
export const PLAN_REASON = 'FOC Forma Personal - Alunos Ilimitados';
export const MP_MANAGE_URL = 'https://www.mercadopago.com.br/subscriptions';

export const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/** Comparação em tempo constante (evita timing attacks em segredos/assinaturas). */
export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}
