// FOC Forma — Edge Function: send-push-notification
// Autenticação (verify_jwt = false no config.toml; validação feita AQUI):
//   (a) Usuário autenticado (Authorization: Bearer <JWT>): { event: 'treino_finalizado' }
//       O destinatário (personal do aluno) é DERIVADO do banco; nada vem do cliente.
//   (b) Interno (header `x-cron-secret` = CRON_SECRET): { event: 'daily' }
//       Lembrete de treino, pagamentos vencendo/em atraso e solicitações pendentes.
// Respostas: 200 { ok, ... } | 401 | 403 | 400 | 503
import { json, preflight } from '../_shared/cors.ts';
import { appBasePath, env, timingSafeEqual } from '../_shared/env.ts';
import { getAdminClient, getAuthedProfile } from '../_shared/supabase.ts';
import { isPushConfigured, sendPushToUser } from '../_shared/push.ts';
import {
  brtDateKey,
  classifyStudentPayment,
  isSubscriptionDunning,
  pendingRequestsMessage,
  selectStudentsForWorkoutReminder,
  studentPaymentMessage,
  trainerSubscriptionMessage,
} from '../_shared/pushRules.ts';

const appRoute = (path: string) => `${appBasePath()}${path}`;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'metodo_nao_permitido' }, 405);
  if (!isPushConfigured()) return json({ error: 'push_nao_configurado' }, 503);

  const body = (await req.json().catch(() => ({}))) as { event?: string };
  const cronHeader = req.headers.get('x-cron-secret') ?? '';

  try {
    // ---------- (b) modo interno / cron ----------
    if (cronHeader) {
      const secret = env('CRON_SECRET');
      if (!secret || !timingSafeEqual(cronHeader, secret))
        return json({ error: 'nao_autorizado' }, 401);
      if (body.event !== 'daily') return json({ error: 'evento_invalido' }, 400);
      return json({ ok: true, summary: await runDaily() });
    }

    // ---------- (a) usuário autenticado ----------
    const authed = await getAuthedProfile(req);
    if (!authed) return json({ error: 'nao_autenticado' }, 401);
    if (body.event !== 'treino_finalizado') return json({ error: 'evento_invalido' }, 400);
    if (authed.profile.role !== 'aluno') return json({ error: 'somente_aluno' }, 403);

    const admin = getAdminClient();
    const today = brtDateKey();
    const { data: student } = await admin
      .from('students')
      .select('id, trainer_id, full_name')
      .eq('user_id', authed.user.id)
      .maybeSingle();
    if (!student) return json({ ok: true, skipped: 'sem_vinculo' });

    // Só notifica se o aluno realmente registrou check-in concluído hoje.
    const { count } = await admin
      .from('workout_checkins')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', student.id)
      .eq('performed_date', today)
      .eq('completed', true);
    if (!count) return json({ ok: true, skipped: 'sem_checkin_hoje' });

    const firstName = String(student.full_name ?? 'Seu aluno').split(' ')[0];
    const result = await sendPushToUser(
      admin,
      student.trainer_id as string,
      'treino_finalizado',
      `treino_finalizado:${student.id}:${today}`,
      {
        title: 'Treino concluído',
        body: `${firstName} concluiu o treino de hoje.`,
        url: appRoute('/personal'),
        tag: `treino-${student.id}`,
      }
    );
    return json({ ok: true, result: result.status });
  } catch (err) {
    console.error('[send-push-notification]', err instanceof Error ? err.message : 'erro');
    return json({ error: 'erro_interno' }, 500);
  }
});

async function runDaily(): Promise<Record<string, number>> {
  const admin = getAdminClient();
  const today = brtDateKey();
  const summary = { lembrete_treino: 0, pagamento_aluno: 0, pagamento_personal: 0, convite: 0 };

  // (b) Lembrete de treino do dia
  const { data: studentRows } = await admin
    .from('students')
    .select('id, user_id, status')
    .not('user_id', 'is', null)
    .eq('status', 'ativo');
  const students = (studentRows ?? []).map((s) => ({
    studentId: s.id as string,
    userId: s.user_id as string | null,
    status: s.status as string,
  }));
  if (students.length > 0) {
    const ids = students.map((s) => s.studentId);
    const activePlan = new Set<string>();
    const checkedToday = new Set<string>();
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const [{ data: plans }, { data: checks }] = await Promise.all([
        admin.from('workout_plans').select('student_id').eq('active', true).in('student_id', chunk),
        admin
          .from('workout_checkins')
          .select('student_id')
          .eq('performed_date', today)
          .in('student_id', chunk),
      ]);
      for (const p of plans ?? []) activePlan.add(p.student_id as string);
      for (const c of checks ?? []) checkedToday.add(c.student_id as string);
    }
    for (const s of selectStudentsForWorkoutReminder(students, activePlan, checkedToday)) {
      const r = await sendPushToUser(
        admin,
        s.userId as string,
        'lembrete_treino',
        `lembrete_treino:${today}`,
        {
          title: 'Hora de treinar',
          body: 'Seu treino de hoje está pronto. Vamos?',
          url: appRoute('/aluno'),
        }
      );
      if (r.status === 'sent') summary.lembrete_treino++;
    }
  }

  // (c1) Mensalidades do aluno vencendo / em atraso
  const { data: payments } = await admin
    .from('student_payments')
    .select('id, student_id, status, due_date')
    .in('status', ['pendente', 'atrasado']);
  const payStudentIds = [...new Set((payments ?? []).map((p) => p.student_id as string))];
  const studentUser = new Map<string, string>();
  for (let i = 0; i < payStudentIds.length; i += 200) {
    const { data } = await admin
      .from('students')
      .select('id, user_id')
      .in('id', payStudentIds.slice(i, i + 200));
    for (const s of data ?? []) if (s.user_id) studentUser.set(s.id as string, s.user_id as string);
  }
  for (const p of payments ?? []) {
    const userId = studentUser.get(p.student_id as string);
    const kind = classifyStudentPayment(p.status as string, p.due_date as string, today);
    if (!userId || !kind) continue;
    const msg = studentPaymentMessage(kind, p.due_date as string);
    const r = await sendPushToUser(
      admin,
      userId,
      'pagamento',
      `pagamento:${p.id}:${kind}:${today}`,
      {
        ...msg,
        url: appRoute('/aluno/pagamentos'),
      }
    );
    if (r.status === 'sent') summary.pagamento_aluno++;
  }

  // (c2) Assinatura do personal em carência / inadimplente
  const { data: subs } = await admin
    .from('trainer_subscriptions')
    .select('id, trainer_id, status')
    .in('status', ['em_carencia', 'inadimplente']);
  for (const sub of subs ?? []) {
    if (!isSubscriptionDunning(sub.status as string)) continue;
    const r = await sendPushToUser(
      admin,
      sub.trainer_id as string,
      'pagamento',
      `pagamento:${sub.id}:${today}`,
      { ...trainerSubscriptionMessage(sub.status as string), url: appRoute('/personal/assinatura') }
    );
    if (r.status === 'sent') summary.pagamento_personal++;
  }

  // (d) Solicitações de alunos pendentes
  const { data: requests } = await admin
    .from('training_requests')
    .select('trainer_id')
    .eq('status', 'pendente');
  const perTrainer = new Map<string, number>();
  for (const r of requests ?? []) {
    perTrainer.set(r.trainer_id as string, (perTrainer.get(r.trainer_id as string) ?? 0) + 1);
  }
  for (const [trainerId, count] of perTrainer) {
    const r = await sendPushToUser(admin, trainerId, 'convite', `convite:${today}`, {
      ...pendingRequestsMessage(count),
      url: appRoute('/personal/alunos'),
    });
    if (r.status === 'sent') summary.convite++;
  }

  return summary;
}
