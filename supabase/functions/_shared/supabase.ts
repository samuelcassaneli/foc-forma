import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';
import { env } from './env.ts';

let adminClient: SupabaseClient | null = null;

/** Cliente com service_role (ignora RLS). Usar SOMENTE no servidor. */
export function getAdminClient(): SupabaseClient {
  if (adminClient) return adminClient;
  const url = env('SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('supabase_admin_nao_configurado');
  adminClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient;
}

export interface AuthedProfile {
  user: User;
  profile: { id: string; role: string; email: string; full_name: string };
}

/**
 * Valida o JWT do usuário (header Authorization) com o client anon + auth.getUser()
 * e carrega o perfil em public.profiles. Retorna null se não autenticado.
 */
export async function getAuthedProfile(req: Request): Promise<AuthedProfile | null> {
  const authHeader = req.headers.get('Authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const jwt = match[1].trim();

  const url = env('SUPABASE_URL');
  const anonKey = env('SUPABASE_ANON_KEY');
  if (!url || !anonKey) throw new Error('supabase_anon_nao_configurado');

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await userClient.auth.getUser(jwt);
  if (error || !data?.user) return null;

  const admin = getAdminClient();
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, role, email, full_name')
    .eq('id', data.user.id)
    .maybeSingle();
  if (profileError) throw new Error(`erro_perfil: ${profileError.message}`);
  if (!profile) return null;

  return { user: data.user, profile: profile as AuthedProfile['profile'] };
}

/** Registra evento em public.activity_logs (service role). Nunca lança erro. */
export async function logActivity(
  userId: string | null,
  eventType: 'pagamento' | 'convite' | 'sistema' | 'erro',
  action: string,
  details: Record<string, unknown> = {}
): Promise<void> {
  try {
    const admin = getAdminClient();
    let profile: { email?: string; full_name?: string; role?: string } | null = null;
    if (userId) {
      const { data } = await admin
        .from('profiles')
        .select('email, full_name, role')
        .eq('id', userId)
        .maybeSingle();
      profile = data;
    }
    await admin.from('activity_logs').insert({
      user_id: userId,
      user_email: profile?.email ?? null,
      user_name: profile?.full_name ?? null,
      user_role: profile?.role ?? null,
      event_type: eventType,
      action,
      details,
    });
  } catch (err) {
    console.error('[activity_logs] falha ao registrar evento', err instanceof Error ? err.message : 'erro');
  }
}
