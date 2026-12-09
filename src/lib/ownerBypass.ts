import type { UserProfile } from '../types/domain';

/**
 * Allowlist do Dono (isento de paywall no frontend — espelhada no backend pela RPC
 * public.is_owner_exempt() da migração 007_trainer_subscriptions_paywall.sql).
 */
const DEFAULT_OWNER_EMAILS = ['samuel@focsmart.com.br'];

export function getOwnerExemptEmails(): string[] {
  const extraRaw = (import.meta.env.VITE_OWNER_EXEMPT_EMAILS || '').trim();
  const extra = extraRaw
    ? extraRaw
        .split(',')
        .map((e: string) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];
  return Array.from(new Set([...DEFAULT_OWNER_EMAILS, ...extra]));
}

export function isOwnerExempt(user: Pick<UserProfile, 'role' | 'email'> | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const email = (user.email || '').trim().toLowerCase();
  return getOwnerExemptEmails().includes(email);
}
