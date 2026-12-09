/**
 * Cloudflare Turnstile (anti-robô) — a Site Key é pública. A validação real do token é feita
 * pelo Supabase Auth (Attack Protection > CAPTCHA com a Secret Key do Turnstile), nunca aqui.
 * Sem Site Key configurada o widget não aparece e o cadastro segue protegido apenas pela
 * confirmação de e-mail e pelo limite por IP do Supabase Auth.
 */
export const TURNSTILE_SITE_KEY: string = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

export function isTurnstileEnabled(): boolean {
  return TURNSTILE_SITE_KEY.length > 0;
}
