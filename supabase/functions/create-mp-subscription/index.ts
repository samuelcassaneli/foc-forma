// FOC Forma — Edge Function: create-mp-subscription
// Cria a assinatura (preapproval) do Personal no Mercado Pago e devolve o init_point.
// Body: { action?: 'subscribe' | 'manage' }
// Respostas:
//   200 { url }                       -> checkout do Mercado Pago (ou link de gestão quando action='manage')
//   200 { alreadyActive: true }       -> assinatura já ativa/cortesia/trial vigente
//   200 { url, manage: true }         -> em carência: atualizar cartão na gestão do Mercado Pago
//   401 { error: 'nao_autenticado' } | 403 { error: 'somente_personal' }
//   503 { error: 'mercadopago_nao_configurado' }
import { json, preflight } from '../_shared/cors.ts';
import {
  appUrl,
  MP_MANAGE_URL,
  PLAN_CODE,
  PLAN_REASON,
  planAmount,
  TRIAL_DAYS,
} from '../_shared/env.ts';
import { getAdminClient, getAuthedProfile, logActivity } from '../_shared/supabase.ts';
import {
  getCollectorAccount,
  isMercadoPagoConfigured,
  isSameEmailIdentity,
  isSamePayerCollectorError,
  maskEmail,
  MercadoPagoError,
  mpCredentialKind,
  mpFetch,
  type MpPreapproval,
} from '../_shared/mercadopago.ts';

interface SubscriptionRow {
  id: string;
  status: string;
  trial_starts_at: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  grace_period_ends_at: string | null;
  provider_subscription_id: string | null;
  manage_payment_url: string | null;
}

function isCurrentlyActive(sub: SubscriptionRow | null): boolean {
  if (!sub) return false;
  const now = Date.now();
  if (sub.status === 'cortesia') return true;
  if (sub.status === 'ativo') {
    return Boolean(sub.current_period_end) && new Date(sub.current_period_end as string).getTime() > now;
  }
  if (sub.status === 'trial') {
    return Boolean(sub.provider_subscription_id) && Boolean(sub.trial_ends_at) &&
      new Date(sub.trial_ends_at as string).getTime() > now;
  }
  return false;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'metodo_nao_permitido' }, 405);

  try {
    const authed = await getAuthedProfile(req);
    if (!authed) return json({ error: 'nao_autenticado' }, 401);
    if (authed.profile.role !== 'personal') return json({ error: 'somente_personal' }, 403);

    const body = (await req.json().catch(() => ({}))) as { action?: string };
    const action = body?.action === 'manage' ? 'manage' : 'subscribe';
    const trainerId = authed.user.id;

    const admin = getAdminClient();
    const { data: subData, error: subError } = await admin
      .from('trainer_subscriptions')
      .select(
        'id, status, trial_starts_at, trial_ends_at, current_period_end, grace_period_ends_at, provider_subscription_id, manage_payment_url'
      )
      .eq('trainer_id', trainerId)
      .maybeSingle();
    if (subError) throw new Error(`erro_assinatura: ${subError.message}`);
    const sub = (subData ?? null) as SubscriptionRow | null;

    // Gestão (troca de cartão / cancelamento) — página segura do próprio Mercado Pago.
    // Cortesia nunca é levada ao Mercado Pago (nem para gestão de cartão).
    if (sub?.status === 'cortesia') return json({ alreadyActive: true, cortesia: true });

    if (action === 'manage') {
      return json({ url: sub?.manage_payment_url || MP_MANAGE_URL });
    }

    if (isCurrentlyActive(sub)) return json({ alreadyActive: true });

    // 1 CPF = 1 conta: sem CPF registrado não há assinatura nem teste grátis
    const { data: sensitive } = await admin
      .from('profile_sensitive')
      .select('user_id')
      .eq('user_id', trainerId)
      .maybeSingle();
    if (!sensitive) return json({ error: 'cpf_obrigatorio' }, 403);

    if (!isMercadoPagoConfigured()) return json({ error: 'mercadopago_nao_configurado' }, 503);

    // Em carência: o Mercado Pago continua tentando a cobrança; o personal só precisa trocar o cartão.
    if (sub?.status === 'em_carencia' && sub.provider_subscription_id) {
      return json({ url: sub.manage_payment_url || MP_MANAGE_URL, manage: true });
    }

    // Reaproveita uma preapproval ainda pendente (evita assinaturas duplicadas). Uma antiga
    // autorizada/pausada só é cancelada DEPOIS que a nova existir (M16).
    let oldToCancel: string | null = null;
    if (sub?.provider_subscription_id) {
      try {
        const existing = await mpFetch<MpPreapproval>(
          `/preapproval/${encodeURIComponent(sub.provider_subscription_id)}`
        );
        if (existing.status === 'pending' && existing.init_point) {
          return json({ url: existing.init_point });
        }
        if (existing.status === 'authorized' || existing.status === 'paused') {
          oldToCancel = existing.id;
        }
      } catch (err) {
        // Preapproval antiga inexistente/inacessível: segue criando uma nova.
        if (!(err instanceof MercadoPagoError) || err.status >= 500) throw err;
      }
    }

    const payerEmail = (authed.user.email || authed.profile.email || '').trim().toLowerCase();
    if (!payerEmail) return json({ error: 'email_ausente' }, 400);

    const amount = planAmount();
    const alreadyHadTrial = Boolean(sub?.trial_starts_at);
    const autoRecurring: Record<string, unknown> = {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: amount,
      currency_id: 'BRL',
    };
    if (!alreadyHadTrial) {
      autoRecurring.free_trial = { frequency: TRIAL_DAYS, frequency_type: 'days' };
    }

    // O MP recusa (400 "User bad request", sem cause) quando o pagador é a própria conta que
    // recebe — inclusive variante com +tag ou pontos no Gmail. Confere antes de chamar.
    let collector: Awaited<ReturnType<typeof getCollectorAccount>> | null = null;
    try {
      collector = await getCollectorAccount();
    } catch (err) {
      console.error('[create-mp-subscription] falha ao ler a conta MP (users/me)',
        err instanceof Error ? err.message : String(err));
    }
    const samePayer = Boolean(collector?.email) && isSameEmailIdentity(payerEmail, collector?.email);
    const diag = {
      credencial: mpCredentialKind(),
      recebedor_site: collector?.site_id ?? null,
      pagador: maskEmail(payerEmail),
      pagador_igual_recebedor: samePayer,
    };
    if (samePayer) {
      console.error('[create-mp-subscription] pagador igual ao recebedor', JSON.stringify(diag));
      return json({ error: 'pagador_igual_recebedor' }, 400);
    }

    // Chave estável por personal + preapproval anterior: cliques repetidos (mesmo minutos depois)
    // devolvem a mesma assinatura em vez de criar outra (M16).
    const idempotencyKey = `focforma-preapproval-${trainerId}-${sub?.provider_subscription_id ?? 'primeira'}`;

    const preapprovalBody = {
      reason: PLAN_REASON,
      external_reference: trainerId,
      payer_email: payerEmail,
      back_url: appUrl('/personal/assinatura?retorno=mp'),
      auto_recurring: autoRecurring,
      status: 'pending',
    };

    let preapproval: MpPreapproval;
    try {
      preapproval = await mpFetch<MpPreapproval>('/preapproval', {
        method: 'POST',
        idempotencyKey,
        body: preapprovalBody,
      });
    } catch (err) {
      // Corpo enviado (sem segredos; e-mail mascarado) + diagnóstico, para achar o campo recusado
      console.error(
        '[create-mp-subscription] POST /preapproval recusado',
        JSON.stringify({
          ...diag,
          enviado: { ...preapprovalBody, payer_email: maskEmail(payerEmail) },
          erro_mp: err instanceof MercadoPagoError ? err.body : String(err),
        })
      );
      throw err;
    }

    if (!preapproval?.id || !preapproval?.init_point) {
      throw new Error('resposta_mercadopago_invalida');
    }

    const nowIso = new Date().toISOString();
    const { error: upsertError } = await admin.from('trainer_subscriptions').upsert(
      {
        trainer_id: trainerId,
        plan_code: PLAN_CODE,
        status: 'pendente',
        monthly_amount_cents: Math.round(amount * 100),
        currency: 'brl',
        provider: 'mercadopago',
        provider_subscription_id: preapproval.id,
        provider_checkout_session_id: preapproval.id,
        manage_payment_url: MP_MANAGE_URL,
        updated_at: nowIso,
      },
      { onConflict: 'trainer_id' }
    );
    if (upsertError) throw new Error(`erro_upsert_assinatura: ${upsertError.message}`);

    if (oldToCancel) {
      try {
        await mpFetch(`/preapproval/${encodeURIComponent(oldToCancel)}`, {
          method: 'PUT',
          body: { status: 'cancelled' },
        });
      } catch (err) {
        await logActivity(trainerId, 'erro', 'Falha ao cancelar preapproval antiga após criar a nova', {
          preapproval_antiga: oldToCancel,
          erro: err instanceof Error ? err.message.slice(0, 200) : String(err),
        });
      }
    }

    await logActivity(trainerId, 'pagamento', 'Checkout de assinatura Mercado Pago criado', {
      preapproval_id: preapproval.id,
      trial: !alreadyHadTrial,
      amount,
    });

    return json({ url: preapproval.init_point });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'erro_desconhecido';
    console.error('[create-mp-subscription] erro', message);
    if (err instanceof MercadoPagoError && err.status === 503) {
      return json({ error: 'mercadopago_nao_configurado' }, 503);
    }
    if (err instanceof MercadoPagoError && err.status === 400 && isSamePayerCollectorError(err)) {
      // Mensagem explícita do MP (o caso comum, sem cause, é barrado antes pela checagem de e-mail)
      // E-mail do pagador é a própria conta do MP que recebe (ex.: variante com +): o MP recusa.
      return json({ error: 'pagador_igual_recebedor' }, 400);
    }
    if (err instanceof MercadoPagoError) {
      return json({ error: 'mercadopago_erro' }, 502);
    }
    return json({ error: 'erro_interno' }, 500);
  }
});
