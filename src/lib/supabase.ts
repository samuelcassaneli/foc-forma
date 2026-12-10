import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  SUPABASE_URL.startsWith('https://') &&
  !SUPABASE_URL.includes('SEU-PROJETO')
);

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

export function requireSupabaseClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Serviço de autenticação e banco de dados não configurado neste ambiente.');
  }
  return client;
}

/**
 * Link de recuperação de senha do Supabase Auth, lido ANTES do client consumir o endereço
 * (detectSessionInUrl limpa o hash e pode disparar PASSWORD_RECOVERY antes da página montar).
 */
const initialAuthParams =
  typeof window !== 'undefined'
    ? `${window.location.hash.replace(/^#/, '')}&${window.location.search.replace(/^\?/, '')}`
    : '';
export const RECOVERY_LINK_DETECTED = /(^|&)type=recovery(&|$)/.test(initialAuthParams);
export const AUTH_LINK_ERROR = /(^|&)error(_code)?=/.test(initialAuthParams);
