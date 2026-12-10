-- ============================================================================
-- FOC Forma — Migração 019: leitura do admin no "Ver como" + cortesia pendente aplicável
-- ============================================================================
-- Requer 008 e 011. Idempotente.
--
-- M21 (auditoria): no "Ver como", exercícios personalizados, fotos de evolução, comunidade,
-- modelos e treino em casa apareciam vazios porque o admin não tinha leitura nessas tabelas.
-- Políticas *_admin_select (somente SELECT, como a 012). Tabelas que não existirem são puladas.
--
-- M11/M22 (auditoria): a cortesia pré-concedida não era aplicada quando o personal já tinha
-- preapproval no Mercado Pago (beco sem saída), e virar cortesia deixava ids/campos de cobrança.
-- admin_redeem_courtesy_grant marca a concessão como usada depois que o painel aplica a
-- cortesia pela Edge Function (que cancela o MP); apply_courtesy_grant_for passa a limpar os
-- campos de cobrança.
-- ============================================================================

-- M21 -----------------------------------------------------------------------
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'exercises', 'assessment_photos', 'lgpd_consents', 'workout_templates',
    'community_posts', 'community_challenges', 'challenge_participants', 'home_sessions'
  ] loop
    if to_regclass('public.' || v_table) is null then
      continue;
    end if;
    execute format('drop policy if exists %I on public.%I', v_table || '_admin_select', v_table);
    execute format(
      'create policy %I on public.%I for select using (public.is_admin())',
      v_table || '_admin_select',
      v_table
    );
  end loop;
end $$;

-- M11: cortesia aplicada no cadastro limpa ids e campos de cobrança ---------
create or replace function public.apply_courtesy_grant_for(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_grant_id uuid;
  v_sub record;
begin
  select lower(u.email) into v_email
  from auth.users u
  where u.id = p_user_id and u.email_confirmed_at is not null;
  if v_email is null then
    return false;
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'personal') then
    return false;
  end if;

  select g.id into v_grant_id
  from public.courtesy_grants g
  where lower(g.email) = v_email and g.revoked_at is null and g.redeemed_at is null
  limit 1;
  if v_grant_id is null then
    return false;
  end if;

  select ts.status, ts.provider_subscription_id into v_sub
  from public.trainer_subscriptions ts
  where ts.trainer_id = p_user_id;

  -- Preapproval possivelmente vivo: o painel aplica pela Edge Function (cancela o MP antes)
  if found and v_sub.provider_subscription_id is not null and v_sub.status <> 'cancelado' then
    return false;
  end if;

  insert into public.trainer_subscriptions (trainer_id, plan_code, status, monthly_amount_cents, provider)
  values (p_user_id, 'cortesia_admin', 'cortesia', 0, 'admin')
  on conflict (trainer_id) do update set
    plan_code = 'cortesia_admin',
    status = 'cortesia',
    monthly_amount_cents = 0,
    provider = 'admin',
    provider_subscription_id = null,
    provider_checkout_session_id = null,
    trial_starts_at = null,
    trial_ends_at = null,
    current_period_start = null,
    current_period_end = null,
    next_billing_date = null,
    grace_period_ends_at = null,
    last_payment_failed_at = null,
    last_payment_failure_reason = null,
    retry_attempts = 0,
    cancel_at_period_end = false,
    manage_payment_url = null,
    updated_at = now();

  update public.courtesy_grants
  set redeemed_by = p_user_id, redeemed_at = now()
  where id = v_grant_id;

  insert into public.activity_logs (user_id, user_email, user_role, event_type, action, details)
  values (
    p_user_id, v_email, 'personal', 'sistema', 'Cortesia pré-concedida aplicada no cadastro',
    jsonb_build_object('grant_id', v_grant_id, 'plan_code', 'cortesia_admin')
  );

  return true;
end;
$$;

revoke execute on function public.apply_courtesy_grant_for(uuid) from public, anon, authenticated;

-- M22: concessão pendente de quem já tem conta -------------------------------
create or replace function public.admin_redeem_courtesy_grant(p_grant_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  perform public.assert_admin();

  if not exists (
    select 1 from public.trainer_subscriptions ts
    where ts.trainer_id = p_user_id and ts.status = 'cortesia'
  ) then
    raise exception 'Aplique a cortesia na assinatura do personal antes de marcar a concessão.'
      using errcode = '22023';
  end if;

  update public.courtesy_grants g
  set redeemed_by = p_user_id, redeemed_at = now()
  where g.id = p_grant_id and g.revoked_at is null and g.redeemed_at is null
  returning g.email into v_email;

  if v_email is null then
    raise exception 'Concessão não encontrada, já usada ou revogada.' using errcode = 'P0002';
  end if;

  perform public.admin_audit(
    'Cortesia pré-concedida aplicada pelo painel',
    jsonb_build_object('grant_id', p_grant_id, 'user_id', p_user_id, 'email', v_email)
  );
end;
$$;

revoke execute on function public.admin_redeem_courtesy_grant(uuid, uuid) from public, anon;
grant execute on function public.admin_redeem_courtesy_grant(uuid, uuid) to authenticated;
