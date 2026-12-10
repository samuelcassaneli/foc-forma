// FOC Forma — Edge Function: billing-reminders (verify_jwt = false; chamada diária via pg_cron)
// Autenticação: header `Authorization: Bearer <CRON_SECRET>`.
// Tarefas por assinatura (exceto cortesia):
//   (a) cartão vencendo em <= 15 e <= 7 dias -> e-mail + card_expiry_notified_15d_at / _7d_at
//   (b) renovação em <= 15 e <= 7 dias       -> e-mail + renewal_notified_at (último aviso do ciclo)
//   (c) em_carencia com carência vencida     -> 'inadimplente' + e-mail de bloqueio
//   (d) trial expirado sem pagamento         -> 'pendente'
//   (e) cancelada no MP com acesso até o fim do período (cancel_at_period_end) e período
//       (ou teste grátis) já vencido          -> 'cancelado'
//   (f) 'ativo' com período pago vencido há mais de 2 dias, sem nova cobrança aprovada
//                                            -> 'inadimplente' + e-mail
// Sem RESEND_API_KEY: transições de status acontecem, e-mails são pulados (e não marcados).
// Resposta: 200 { ok, processed, summary: {...} }
import { json } from '../_shared/cors.ts';
import { addDays, appUrl, DAY_MS, env, timingSafeEqual } from '../_shared/env.ts';
import { getAdminClient, logActivity } from '../_shared/supabase.ts';
import { sendPushToUser } from '../_shared/push.ts';
import { emailLayout, escapeHtml, isEmailConfigured, sendEmail } from '../_shared/email.ts';

interface SubRow {
  id: string;
  trainer_id: string;
  status: string;
  monthly_amount_cents: number | null;
  trial_starts_at: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  next_billing_date: string | null;
  grace_period_ends_at: string | null;
  card_brand: string | null;
  card_last4: string | null;
  card_exp_month: number | null;
  card_exp_year: number | null;
  card_expiry_notified_15d_at: string | null;
  card_expiry_notified_7d_at: string | null;
  renewal_notified_at: string | null;
}

interface Summary {
  card_expiry_15d: number;
  card_expiry_7d: number;
  renewal_15d: number;
  renewal_7d: number;
  blocked_inadimplente: number;
  trial_expired_pendente: number;
  cancelled_at_period_end: number;
  expired_active_inadimplente: number;
  emails_sent: number;
  emails_skipped: number;
  emails_failed: number;
  push_sent: number;
  errors: number;
}

/** Tolerância para o webhook do 1º pagamento pós-trial chegar antes de rebaixar para 'pendente'. */
const TRIAL_EXPIRY_TOLERANCE_MS = 12 * 60 * 60 * 1000;

function formatDate(d: Date): string {
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function daysUntil(target: Date, now: Date): number {
  return Math.ceil((target.getTime() - now.getTime()) / DAY_MS);
}

/** Último instante do mês de validade do cartão (UTC). */
function cardExpiryDate(month: number, year: number): Date {
  return new Date(Date.UTC(year, month, 0, 23, 59, 59));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') return json({ error: 'metodo_nao_permitido' }, 405);

  const cronSecret = env('CRON_SECRET');
  if (!cronSecret) return json({ error: 'cron_nao_configurado' }, 503);
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token || !timingSafeEqual(token, cronSecret)) return json({ error: 'nao_autorizado' }, 401);

  const admin = getAdminClient();
  const now = new Date();
  const emailOn = isEmailConfigured();
  const manageUrl = appUrl('/personal/assinatura');
  const summary: Summary = {
    card_expiry_15d: 0,
    card_expiry_7d: 0,
    renewal_15d: 0,
    renewal_7d: 0,
    blocked_inadimplente: 0,
    trial_expired_pendente: 0,
    cancelled_at_period_end: 0,
    expired_active_inadimplente: 0,
    emails_sent: 0,
    emails_skipped: 0,
    emails_failed: 0,
    push_sent: 0,
    errors: 0,
  };

  const { data: subsData, error: subsError } = await admin
    .from('trainer_subscriptions')
    .select(
      'id, trainer_id, status, monthly_amount_cents, trial_starts_at, trial_ends_at, current_period_end, cancel_at_period_end, next_billing_date, grace_period_ends_at, card_brand, card_last4, card_exp_month, card_exp_year, card_expiry_notified_15d_at, card_expiry_notified_7d_at, renewal_notified_at'
    )
    .neq('status', 'cortesia');
  if (subsError) {
    console.error('[billing-reminders] erro ao listar assinaturas', subsError.message);
    return json({ error: 'erro_listar_assinaturas' }, 500);
  }
  const subs = (subsData ?? []) as SubRow[];

  const trainerIds = [...new Set(subs.map((s) => s.trainer_id))];
  const profiles = new Map<string, { email: string; full_name: string }>();
  for (let i = 0; i < trainerIds.length; i += 200) {
    const chunk = trainerIds.slice(i, i + 200);
    const { data, error } = await admin.from('profiles').select('id, email, full_name').in('id', chunk);
    if (error) {
      console.error('[billing-reminders] erro ao listar perfis', error.message);
      return json({ error: 'erro_listar_perfis' }, 500);
    }
    for (const p of data ?? []) profiles.set(p.id as string, { email: p.email as string, full_name: p.full_name as string });
  }

  async function notify(to: string | undefined, subject: string, html: string): Promise<boolean> {
    if (!to) return false;
    if (!emailOn) {
      summary.emails_skipped++;
      return false;
    }
    const res = await sendEmail(to, subject, html);
    if (res.sent) {
      summary.emails_sent++;
      return true;
    }
    summary.emails_failed++;
    console.error('[billing-reminders] falha no envio', res.error ?? 'erro');
    return false;
  }

  // Web Push ao lado do e-mail (mesma lógica de envio/dedupe do _shared/push.ts).
  async function pushTrainer(trainerId: string, kind: string, title: string, body: string): Promise<void> {
    const r = await sendPushToUser(admin, trainerId, 'pagamento', `pagamento:billing:${trainerId}:${kind}`, {
      title,
      body,
      url: manageUrl.replace(/^https?:\/\/[^/]+/, ''),
    });
    if (r.status === 'sent') summary.push_sent++;
  }

  async function patchSub(trainerId: string, patch: Record<string, unknown>): Promise<void> {
    const { error } = await admin
      .from('trainer_subscriptions')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('trainer_id', trainerId);
    if (error) throw new Error(`erro_update: ${error.message}`);
  }

  for (const sub of subs) {
    try {
      const profile = profiles.get(sub.trainer_id);
      const firstName = escapeHtml((profile?.full_name ?? '').split(' ')[0] || 'Personal');
      let status = sub.status;

      // (c) Carência vencida -> inadimplente + e-mail de bloqueio
      if (status === 'em_carencia' && sub.grace_period_ends_at && new Date(sub.grace_period_ends_at) <= now) {
        await patchSub(sub.trainer_id, { status: 'inadimplente' });
        status = 'inadimplente';
        summary.blocked_inadimplente++;
        await logActivity(sub.trainer_id, 'pagamento', 'Carência encerrada: assinatura marcada como inadimplente', {
          grace_period_ends_at: sub.grace_period_ends_at,
        });
        await pushTrainer(
          sub.trainer_id,
          `bloqueio:${sub.grace_period_ends_at ?? ''}`,
          'Acesso pausado por falta de pagamento',
          'O período de carência terminou. Atualize seu cartão para voltar a usar o painel.'
        );
        await notify(
          profile?.email,
          'Seu acesso ao FOC Forma foi pausado',
          emailLayout({
            title: 'Acesso pausado por falta de pagamento',
            paragraphs: [
              `Olá, ${firstName}.`,
              'Não conseguimos confirmar o pagamento da sua assinatura nos últimos 7 dias e o período de carência terminou. Por isso, o acesso ao painel do personal foi pausado.',
              'Seus alunos, treinos e avaliações continuam guardados com segurança. Assim que o pagamento for confirmado, tudo volta a funcionar normalmente.',
            ],
            ctaLabel: 'Atualizar cartão',
            ctaUrl: manageUrl,
          })
        );
      }

      // (e) Cancelada no MP: o acesso pago (ou o teste) acabou -> 'cancelado'
      if (sub.cancel_at_period_end && (status === 'ativo' || status === 'trial')) {
        const endIso = status === 'ativo' ? sub.current_period_end : sub.trial_ends_at;
        if (!endIso || new Date(endIso).getTime() <= now.getTime()) {
          await patchSub(sub.trainer_id, {
            status: 'cancelado',
            cancel_at_period_end: false,
            cancelled_at: now.toISOString(),
          });
          summary.cancelled_at_period_end++;
          await logActivity(sub.trainer_id, 'pagamento', 'Assinatura cancelada: fim do período pago', {
            period_end: endIso,
          });
          continue;
        }
      }

      // (f) Ativo com período pago vencido e nenhuma renovação aprovada (webhook perdido ou
      // cobrança que nunca aconteceu) -> inadimplente. Tolerância de 2 dias para o MP processar.
      if (
        status === 'ativo' &&
        !sub.cancel_at_period_end &&
        sub.current_period_end &&
        new Date(sub.current_period_end).getTime() + 2 * DAY_MS <= now.getTime()
      ) {
        const { count, error } = await admin
          .from('trainer_invoices')
          .select('id', { count: 'exact', head: true })
          .eq('trainer_id', sub.trainer_id)
          .eq('status', 'aprovado')
          .gt('billing_period_end', sub.current_period_end);
        if (error) throw new Error(`erro_faturas: ${error.message}`);
        if (!count) {
          await patchSub(sub.trainer_id, { status: 'inadimplente' });
          status = 'inadimplente';
          summary.expired_active_inadimplente++;
          await logActivity(sub.trainer_id, 'pagamento', 'Período pago vencido sem renovação: inadimplente', {
            current_period_end: sub.current_period_end,
          });
          await pushTrainer(
            sub.trainer_id,
            `vencida:${sub.current_period_end}`,
            'Assinatura vencida',
            'Não recebemos a renovação da sua assinatura. Atualize o pagamento para voltar ao painel.'
          );
          await notify(
            profile?.email,
            'Sua assinatura do FOC Forma venceu',
            emailLayout({
              title: 'Assinatura vencida',
              paragraphs: [
                `Olá, ${firstName}.`,
                'O período pago da sua assinatura terminou e não recebemos a renovação. Por isso, o acesso ao painel do personal foi pausado.',
                'Seus alunos, treinos e avaliações continuam guardados. Assim que o pagamento for confirmado, tudo volta a funcionar.',
              ],
              ctaLabel: 'Regularizar assinatura',
              ctaUrl: appUrl('/personal/assinatura'),
            })
          );
          continue;
        }
      }

      // (d) Trial expirado sem pagamento -> pendente
      if (
        status === 'trial' &&
        sub.trial_ends_at &&
        new Date(sub.trial_ends_at).getTime() + TRIAL_EXPIRY_TOLERANCE_MS <= now.getTime()
      ) {
        let paidQuery = admin
          .from('trainer_invoices')
          .select('id', { count: 'exact', head: true })
          .eq('trainer_id', sub.trainer_id)
          .eq('status', 'aprovado');
        // Sem trial_starts_at (registro antigo): considera o início como 7 dias antes do fim,
        // para uma fatura antiga não "manter" o teste vencido para sempre
        const trialStartIso =
          sub.trial_starts_at ?? addDays(new Date(sub.trial_ends_at), -7).toISOString();
        paidQuery = paidQuery.gte('paid_at', trialStartIso);
        const { count, error } = await paidQuery;
        if (error) throw new Error(`erro_faturas: ${error.message}`);
        if (!count) {
          await patchSub(sub.trainer_id, { status: 'pendente' });
          status = 'pendente';
          summary.trial_expired_pendente++;
          await logActivity(sub.trainer_id, 'pagamento', 'Trial expirado sem pagamento: assinatura pendente', {
            trial_ends_at: sub.trial_ends_at,
          });
        }
      }

      const isBillable = ['ativo', 'trial', 'em_carencia'].includes(status);

      // (a) Cartão vencendo
      if (isBillable && sub.card_exp_month && sub.card_exp_year) {
        const expiry = cardExpiryDate(sub.card_exp_month, sub.card_exp_year);
        const left = daysUntil(expiry, now);
        const window = left <= 7 && !sub.card_expiry_notified_7d_at
          ? 7
          : left <= 15 && left > 7 && !sub.card_expiry_notified_15d_at
            ? 15
            : 0;
        if (window) {
          const cardLabel = sub.card_last4
            ? `${escapeHtml(sub.card_brand ?? 'Cartão')} final ${escapeHtml(sub.card_last4)}`
            : 'seu cartão cadastrado';
          const validity = `${String(sub.card_exp_month).padStart(2, '0')}/${sub.card_exp_year}`;
          await pushTrainer(
            sub.trainer_id,
            `cartao${window}:${sub.card_exp_year}-${sub.card_exp_month}`,
            left <= 0 ? 'Cartão vencido' : 'Seu cartão está perto de vencer',
            left <= 0
              ? 'Atualize o cartão para evitar a interrupção do acesso.'
              : `O cartão vence em ${String(sub.card_exp_month).padStart(2, '0')}/${sub.card_exp_year}. Atualize com antecedência.`
          );
          const sent = await notify(
            profile?.email,
            left <= 0 ? 'Seu cartão cadastrado venceu' : `Seu cartão vence em ${left} dia${left === 1 ? '' : 's'}`,
            emailLayout({
              title: left <= 0 ? 'Cartão vencido' : 'Seu cartão está perto do vencimento',
              paragraphs: [
                `Olá, ${firstName}.`,
                left <= 0
                  ? `O ${cardLabel} (validade ${validity}) já venceu. Atualize o cartão para evitar a interrupção do seu acesso ao FOC Forma.`
                  : `O ${cardLabel} vence em <strong>${validity}</strong>. Para a próxima cobrança acontecer sem interrupções, atualize o cartão com antecedência.`,
                'A troca é feita no ambiente seguro do Mercado Pago. O FOC Forma nunca vê nem guarda o número completo do cartão.',
              ],
              ctaLabel: 'Atualizar cartão',
              ctaUrl: manageUrl,
            })
          );
          if (sent) {
            const patch: Record<string, unknown> = {};
            if (window === 7) {
              patch.card_expiry_notified_7d_at = now.toISOString();
              if (!sub.card_expiry_notified_15d_at) patch.card_expiry_notified_15d_at = now.toISOString();
              summary.card_expiry_7d++;
            } else {
              patch.card_expiry_notified_15d_at = now.toISOString();
              summary.card_expiry_15d++;
            }
            await patchSub(sub.trainer_id, patch);
          }
        }
      }

      // (b) Renovação próxima (renewal_notified_at = último aviso enviado no ciclo atual)
      if ((status === 'ativo' || status === 'trial') && sub.next_billing_date) {
        const billing = new Date(sub.next_billing_date);
        const left = daysUntil(billing, now);
        if (left >= 0 && left <= 15) {
          const window = left <= 7 ? 7 : 15;
          const windowStart = addDays(billing, -window);
          const lastNotice = sub.renewal_notified_at ? new Date(sub.renewal_notified_at) : null;
          const alreadyNotified = lastNotice !== null && lastNotice >= windowStart;
          if (!alreadyNotified) {
            const amount = formatBrl(sub.monthly_amount_cents ?? 3990);
            const cardInfo = sub.card_last4
              ? ` no ${escapeHtml(sub.card_brand ?? 'cartão')} final ${escapeHtml(sub.card_last4)}`
              : '';
            await pushTrainer(
              sub.trainer_id,
              `renovacao${window}:${sub.next_billing_date}`,
              status === 'trial' ? 'Seu teste gratuito está acabando' : 'Sua assinatura será renovada',
              `A cobrança de ${amount} será feita em ${formatDate(billing)}.`
            );
            const sent = await notify(
              profile?.email,
              status === 'trial'
                ? `Seu período de teste termina em ${formatDate(billing)}`
                : `Renovação da sua assinatura em ${formatDate(billing)}`,
              emailLayout({
                title: status === 'trial' ? 'Seu teste gratuito está acabando' : 'Sua assinatura será renovada',
                paragraphs: [
                  `Olá, ${firstName}.`,
                  `A cobrança de <strong>${amount}</strong> da assinatura FOC Forma Personal (alunos ilimitados) será feita em <strong>${formatDate(billing)}</strong>${cardInfo}.`,
                  'Se precisar trocar o cartão antes disso, use o botão abaixo. Nada mais é necessário: a renovação é automática.',
                ],
                ctaLabel: 'Atualizar cartão',
                ctaUrl: manageUrl,
              })
            );
            if (sent) {
              await patchSub(sub.trainer_id, { renewal_notified_at: now.toISOString() });
              if (window === 7) summary.renewal_7d++;
              else summary.renewal_15d++;
            }
          }
        }
      }
    } catch (err) {
      summary.errors++;
      console.error('[billing-reminders] erro na assinatura', sub.id, err instanceof Error ? err.message : 'erro');
    }
  }

  return json({ ok: true, processed: subs.length, emailConfigured: emailOn, summary });
});
