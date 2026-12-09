// Envio de Web Push (VAPID) com controle de preferências e anti-duplicidade.
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...). Nunca logar valores.
import webpush from 'npm:web-push@3';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { env } from './env.ts';
import { sanitizeAppUrl, type PushCategory } from './pushRules.ts';

let vapidReady = false;

export function isPushConfigured(): boolean {
  return Boolean(env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY') && env('VAPID_SUBJECT'));
}

function ensureVapid(): void {
  if (vapidReady) return;
  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
  vapidReady = true;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export interface PushResult {
  status:
    | 'sent'
    | 'skipped_preference'
    | 'skipped_duplicate'
    | 'no_subscription'
    | 'not_configured'
    | 'error';
  delivered: number;
}

/**
 * Envia push a todos os dispositivos do usuário respeitando preferências
 * (default: tudo ligado) e deduplicando por (user_id, dedupe_key).
 */
export async function sendPushToUser(
  admin: SupabaseClient,
  userId: string,
  category: PushCategory,
  dedupeKey: string,
  payload: PushPayload
): Promise<PushResult> {
  if (!isPushConfigured()) return { status: 'not_configured', delivered: 0 };
  try {
    ensureVapid();

    const { data: prefs } = await admin
      .from('notification_preferences')
      .select('push_enabled, treino_finalizado, lembrete_treino, pagamento, convite')
      .eq('user_id', userId)
      .maybeSingle();
    if (prefs) {
      const row = prefs as Record<string, boolean>;
      if (row.push_enabled === false || row[category] === false) {
        return { status: 'skipped_preference', delivered: 0 };
      }
    }

    const { data: subs, error: subsError } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth, failure_count')
      .eq('user_id', userId);
    if (subsError) throw new Error(subsError.message);
    if (!subs || subs.length === 0) return { status: 'no_subscription', delivered: 0 };

    // Anti-duplicidade: o unique (user_id, dedupe_key) decide quem envia.
    const { error: logError } = await admin
      .from('push_notification_log')
      .insert({ user_id: userId, category, dedupe_key: dedupeKey });
    if (logError) {
      if (logError.code === '23505') return { status: 'skipped_duplicate', delivered: 0 };
      throw new Error(logError.message);
    }

    const message = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: sanitizeAppUrl(payload.url),
      tag: payload.tag ?? category,
    });

    let delivered = 0;
    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          message,
          { TTL: 60 * 60 * 12, urgency: 'normal' }
        );
        delivered++;
        await admin
          .from('push_subscriptions')
          .update({ last_used_at: new Date().toISOString(), failure_count: 0 })
          .eq('id', sub.id);
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          await admin.from('push_subscriptions').delete().eq('id', sub.id);
        } else {
          await admin
            .from('push_subscriptions')
            .update({ failure_count: (sub.failure_count ?? 0) + 1 })
            .eq('id', sub.id);
        }
      }
    }
    return { status: 'sent', delivered };
  } catch (err) {
    console.error('[push] falha ao enviar', err instanceof Error ? err.message : 'erro');
    return { status: 'error', delivered: 0 };
  }
}
