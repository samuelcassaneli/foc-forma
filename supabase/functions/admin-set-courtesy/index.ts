// FOC Forma — Edge Function: admin-set-courtesy
// O dono/admin troca um personal existente para CORTESIA (isento). Antes de trocar, cancela o
// preapproval do Mercado Pago (MP_ACCESS_TOKEN) para o personal não ser cobrado.
// Body: { trainerId: string }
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

    const body = (await req.json().catch(() => ({}))) as { trainerId?: string };
    const trainerId = String(body?.trainerId ?? '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(trainerId)) return json({ error: 'trainer_invalido' }, 400);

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
      await logActivity(authed.user.id, 'erro', 'Falha ao cancelar preapproval para cortesia', {
        trainer_id: trainerId,
        preapproval_id: sub?.provider_subscription_id ?? null,
        erro: message.slice(0, 300),
      });
      return json({ error: 'mp_cancelamento_falhou', message }, 502);
    }

    const patch = courtesySubscriptionPatch(new Date().toISOString());
    const { error: upError } = sub
      ? await admin.from('trainer_subscriptions').update(patch).eq('trainer_id', trainerId)
      : await admin
          .from('trainer_subscriptions')
          .insert({ ...patch, trainer_id: trainerId, provider: 'admin' });
    if (upError) throw new Error(`erro_gravar_cortesia: ${upError.message}`);

    await logActivity(authed.user.id, 'sistema', 'Admin concedeu cortesia ao personal', {
      trainer_id: trainerId,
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
