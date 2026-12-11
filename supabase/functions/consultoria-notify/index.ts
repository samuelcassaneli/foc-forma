// FOC Forma — Edge Function: consultoria-notify
// Autenticação (verify_jwt = false no config.toml; validação feita AQUI):
//   (a) Usuário autenticado (Authorization: Bearer <JWT>): { consultoria_id }
//       Chamado pelo app depois de cada ação (solicitar, confirmar, recusar, cancelar). Quem
//       chama precisa ser o personal ou o aluno da consultoria; destinatário e texto saem do
//       STATUS ATUAL no banco (nada do conteúdo vem do cliente). Mesmo status não avisa 2x.
//   (b) Interno (header `x-cron-secret` = CRON_SECRET): { event: 'lembretes' }
//       Lembrete 1 h antes para os dois lados (cron a cada 10 min).
// Canais: Web Push (VAPID) + e-mail (Resend). Sem WhatsApp/SMS.
// Respostas: 200 { ok, ... } | 400 | 401 | 403 | 404 | 500
import { json, preflight } from '../_shared/cors.ts';
import { appUrl, env, timingSafeEqual } from '../_shared/env.ts';
import { getAdminClient, getAuthedProfile } from '../_shared/supabase.ts';
import { sendPushToUser } from '../_shared/push.ts';
import { emailLayout, escapeHtml, sendEmail } from '../_shared/email.ts';
import {
  noticeForStatus,
  reminderNotices,
  REMINDER_WINDOW_MIN,
  type ConsultoriaNotice,
  type ConsultoriaRow,
} from '../_shared/consultoriaRules.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const COLUMNS =
  'id, personal_id, aluno_id, aluno_nome, personal_nome, data_hora, modo, status, local, resposta_personal, horario_sugerido, cancelado_por, criado_por';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'metodo_nao_permitido' }, 405);

  const body = (await req.json().catch(() => ({}))) as { event?: string; consultoria_id?: string };
  const cronHeader = req.headers.get('x-cron-secret') ?? '';

  try {
    if (cronHeader) {
      const secret = env('CRON_SECRET');
      if (!secret || !timingSafeEqual(cronHeader, secret)) return json({ error: 'nao_autorizado' }, 401);
      if (body.event !== 'lembretes') return json({ error: 'evento_invalido' }, 400);
      return json({ ok: true, summary: await runReminders() });
    }

    const authed = await getAuthedProfile(req);
    if (!authed) return json({ error: 'nao_autenticado' }, 401);
    const id = String(body.consultoria_id ?? '');
    if (!UUID_RE.test(id)) return json({ error: 'consultoria_invalida' }, 400);

    const admin = getAdminClient();
    const { data, error } = await admin.from('consultorias').select(COLUMNS).eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    const row = data as ConsultoriaRow | null;
    if (!row) return json({ error: 'nao_encontrada' }, 404);
    if (row.personal_id !== authed.user.id && row.aluno_id !== authed.user.id) {
      return json({ error: 'sem_permissao' }, 403);
    }

    const notice = noticeForStatus(row);
    if (!notice) return json({ ok: true, skipped: 'sem_aviso' });
    return json({ ok: true, result: await deliver(admin, notice) });
  } catch (err) {
    console.error('[consultoria-notify]', err instanceof Error ? err.message : 'erro');
    return json({ error: 'erro_interno' }, 500);
  }
});

async function deliver(
  admin: SupabaseClient,
  notice: ConsultoriaNotice
): Promise<{ push: string; email: string }> {
  const push = await sendPushToUser(admin, notice.to, 'consultoria', notice.dedupeKey, {
    title: notice.title,
    body: notice.body,
    url: `/app${notice.route}`,
    tag: notice.dedupeKey,
  });

  // E-mail: mesma chave anti-duplicidade (no log de push, com prefixo) antes de enviar
  let email = 'skipped';
  const { error: claimError } = await admin
    .from('push_notification_log')
    .insert({ user_id: notice.to, category: 'consultoria_email', dedupe_key: `email:${notice.dedupeKey}` });
  if (claimError) {
    email = claimError.code === '23505' ? 'duplicado' : 'erro_log';
  } else {
    const { data: profile } = await admin
      .from('profiles')
      .select('email')
      .eq('id', notice.to)
      .maybeSingle();
    const to = (profile?.email as string | undefined)?.trim();
    if (to) {
      const html = emailLayout({
        title: notice.title,
        preheader: notice.body,
        paragraphs: [escapeHtml(notice.body)],
        ctaLabel: 'Abrir no FOC Forma',
        ctaUrl: appUrl(notice.route),
        footnote: 'Você recebe este aviso porque tem uma consultoria agendada pelo FOC Forma.',
      });
      const res = await sendEmail(to, notice.title, html);
      email = res.sent ? 'enviado' : res.skipped ? 'nao_configurado' : 'erro';
      if (res.error) console.error('[consultoria-notify] e-mail', res.error);
    } else {
      email = 'sem_email';
    }
  }
  return { push: push.status, email };
}

async function runReminders(): Promise<{ consultorias: number; avisos: number }> {
  const admin = getAdminClient();
  const now = new Date();
  const until = new Date(now.getTime() + REMINDER_WINDOW_MIN * 60_000);
  const { data, error } = await admin
    .from('consultorias')
    .select(COLUMNS)
    .eq('status', 'confirmada')
    .is('lembrete_enviado_em', null)
    .gt('data_hora', now.toISOString())
    .lte('data_hora', until.toISOString())
    .limit(200);
  if (error) throw new Error(error.message);

  let consultorias = 0;
  let avisos = 0;
  for (const row of (data ?? []) as ConsultoriaRow[]) {
    // Reserva o lembrete antes de enviar (duas execuções do cron não avisam em dobro)
    const { data: claimed } = await admin
      .from('consultorias')
      .update({ lembrete_enviado_em: new Date().toISOString() })
      .eq('id', row.id)
      .is('lembrete_enviado_em', null)
      .select('id');
    if (!claimed || claimed.length === 0) continue;
    consultorias++;
    for (const notice of reminderNotices(row)) {
      await deliver(admin, notice);
      avisos++;
    }
  }
  return { consultorias, avisos };
}
