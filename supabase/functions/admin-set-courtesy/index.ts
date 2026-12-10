// FOC Forma — Edge Function: admin-set-courtesy (ações do admin na assinatura do personal)
// Toda ação que tira o personal da cobrança normal cancela ANTES o preapproval do Mercado Pago
// (MP_ACCESS_TOKEN), para ninguém ser cobrado depois de cortesia, cancelamento ou exclusão.
// Body: { trainerId: string, action?: 'cortesia' | 'cancelado' | 'inadimplente' | 'excluir' }
//   (action omitida = 'cortesia', compatível com a versão anterior)
// Respostas:
//   200 { ok: true, preapproval: 'sem_preapproval' | 'ja_cancelado' | 'cancelado' }
//   401 nao_autenticado | 403 somente_admin | 404 personal_nao_encontrado
//   502 { error: 'mp_cancelamento_falhou' } -> nada foi alterado (evita "cortesia" ainda cobrada)
import { json, preflight } from '../_shared/cors.ts';
import { getAdminClient, getAuthedProfile, logActivity } from '../_shared/supabase.ts';
import { MercadoPagoError, mpFetch, type MpPreapproval } from '../_shared/mercadopago.ts';
import {
  cancelPreapprovalIfActive,
  courtesySubscriptionPatch,
  parseAdminSubscriptionAction,
  stoppedSubscriptionPatch,
  type PreapprovalGateway,
} from '../_shared/courtesy.ts';

const mpGateway: PreapprovalGateway = {
  async getStatus(id) {
    try {
      const pre = await mpFetch<MpPreapproval>(`/preapproval/${encodeURIComponent(id)}`);
      return pre.status ?? 'unknown';
    } catch (err) {
      if (err instanceof MercadoPagoError && err.status === 404) return null;
      throw err;
    }
  },
  async cancel(id) {
    await mpFetch(`/preapproval/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { status: 'cancelled' },
    });
  },
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'metodo_nao_permitido' }, 405);

  try {
    const authed = await getAuthedProfile(req);
    if (!authed) return json({ error: 'nao_autenticado' }, 401);
    if (authed.profile.role !== 'admin') return json({ error: 'somente_admin' }, 403);

    const body = (await req.json().catch(() => ({}))) as { trainerId?: string; action?: string };
    const trainerId = String(body?.trainerId ?? '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(trainerId)) return json({ error: 'trainer_invalido' }, 400);
    const adminAction = parseAdminSubscriptionAction(body?.action);
    if (!adminAction) return json({ error: 'acao_invalida' }, 400);

    const admin = getAdminClient();
    const { data: target } = await admin
      .from('profiles')
      .select('id, role')
      .eq('id', trainerId)
      .maybeSingle();
    if (!target || target.role !== 'personal') {
      return json({ error: 'personal_nao_encontrado' }, 404);
    }

    const { data: sub, error: subError } = await admin
      .from('trainer_subscriptions')
      .select('id, status, provider_subscription_id')
      .eq('trainer_id', trainerId)
      .maybeSingle();
    if (subError) throw new Error(`erro_assinatura: ${subError.message}`);

    let outcome;
    try {
      outcome = await cancelPreapprovalIfActive(sub?.provider_subscription_id, mpGateway);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await logActivity(authed.user.id, 'erro', `Falha ao cancelar preapproval (${adminAction})`, {
        trainer_id: trainerId,
        preapproval_id: sub?.provider_subscription_id ?? null,
        erro: message.slice(0, 300),
      });
      return json({ error: 'mp_cancelamento_falhou', message }, 502);
    }

    const nowIso = new Date().toISOString();
    let upError: { message: string } | null = null;
    if (adminAction === 'excluir') {
      ({ error: upError } = await admin
        .from('trainer_subscriptions')
        .delete()
        .eq('trainer_id', trainerId));
    } else {
      const patch =
        adminAction === 'cortesia'
          ? courtesySubscriptionPatch(nowIso)
          : stoppedSubscriptionPatch(adminAction, nowIso);
      ({ error: upError } = sub
        ? await admin.from('trainer_subscriptions').update(patch).eq('trainer_id', trainerId)
        : await admin
            .from('trainer_subscriptions')
            .insert({ ...patch, trainer_id: trainerId, provider: 'admin' }));
    }
    if (upError) throw new Error(`erro_gravar_assinatura: ${upError.message}`);

    const actionLabel: Record<string, string> = {
      cortesia: 'Admin concedeu cortesia ao personal',
      cancelado: 'Admin cancelou a assinatura do personal',
      inadimplente: 'Admin marcou a assinatura como inadimplente',
      excluir: 'Admin excluiu a assinatura do personal',
    };
    await logActivity(authed.user.id, 'sistema', actionLabel[adminAction], {
      trainer_id: trainerId,
      acao: adminAction,
      status_anterior: sub?.status ?? 'sem_assinatura',
      preapproval_id: sub?.provider_subscription_id ?? null,
      preapproval: outcome,
    });

    return json({ ok: true, preapproval: outcome });
  } catch (err) {
    console.error('admin-set-courtesy', err instanceof Error ? err.message : err);
    return json({ error: 'erro_interno' }, 500);
  }
});
