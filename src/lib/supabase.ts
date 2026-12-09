import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * ============================================================================
 * PONTO DE INTEGRAÇÃO SUPABASE — FOC Forma
 * ============================================================================
 * Quando o Samuel fornecer as chaves do projeto Supabase (via Secure Vault),
 * adicione no arquivo `.env.local` (NUNCA commite chaves no repositório):
 *
 *   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
 *   VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
 *
 * IMPORTANTE: Apenas a chave `anon` entra no frontend. A `service_role` key
 * NUNCA deve estar no código do cliente. O controle de acesso é garantido
 * por Row Level Security (RLS) no Postgres (ver supabase/migrations/001_initial_schema.sql).
 * ============================================================================
 */

// >>> ENTRADA DA URL DO SUPABASE (fornecida pelo Samuel em .env.local)
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim() || '';

// >>> ENTRADA DA CHAVE ANÔNIMA (ANON KEY) DO SUPABASE (fornecida pelo Samuel em .env.local)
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

export function getBackendMode(): 'supabase' | 'demo_local' {
  return isSupabaseConfigured ? 'supabase' : 'demo_local';
}
