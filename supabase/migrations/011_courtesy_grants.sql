-- ============================================================================
-- FOC Forma — Migração 011: cortesia pré-concedida + cortesia sem cobrança do Mercado Pago
-- ============================================================================
-- Requer 007 e 008 (assert_admin, admin_audit). Idempotente.
--
-- Problemas corrigidos:
--   1) O personal precisava passar pelo checkout do Mercado Pago (cartão + trial) antes do dono
--      conseguir trocá-lo para cortesia. Agora o dono PRÉ-CONCEDE a cortesia pelo e-mail: quando
--      esse e-mail se cadastra e confirma, a assinatura nasce como cortesia (plano cortesia_admin,
--      0 centavos) e o checkout nunca aparece (get_my_subscription_status devolve acesso).
--   2) Trocar para cortesia pela RPC admin_update_subscription não cancelava o preapproval do
--      Mercado Pago (o isento podia ser cobrado). Agora, se houver preapproval vivo, a troca só
--      é aceita pela Edge Function admin-set-courtesy, que cancela no MP antes de gravar.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Pré-concessões (RLS: só admin lê; escrita só pelas RPCs abaixo)
-- ----------------------------------------------------------------------------
create table if not exists public.courtesy_grants (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  note text,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  redeemed_by uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz,
  revoked_at timestamptz
);

-- Uma pré-concessão ativa (não revogada) por e-mail
create unique index if not exists courtesy_grants_active_email_uidx
  on public.courtesy_grants (lower(email))
  where revoked_at is null;

alter table public.courtesy_grants enable row level security;

drop policy if exists "courtesy_grants_admin_select" on public.courtesy_grants;
create policy "courtesy_grants_admin_select" on public.courtesy_grants
  for select using (public.is_admin());

revoke all on public.courtesy_grants from anon;
revoke insert, update, delete on public.courtesy_grants from authenticated;
grant select on public.courtesy_grants to authenticated;

-- ----------------------------------------------------------------------------
-- 2) Aplicar a cortesia a um usuário (interno: triggers; sem EXECUTE para clientes)
-- ----------------------------------------------------------------------------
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
  -- Só e-mail CONFIRMADO conta (ninguém "pega" a cortesia de outro cadastrando o e-mail dele)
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

  -- Já tem preapproval no MP: não troca aqui (precisa cancelar no MP pela admin-set-courtesy)
  if found and v_sub.provider_subscription_id is not null and v_sub.status <> 'cancelado' then
    return false;
  end if;

  insert into public.trainer_subscriptions (
    trainer_id, plan_code, status, monthly_amount_cents, provider,
    trial_starts_at, trial_ends_at, current_period_end, next_billing_date, grace_period_ends_at
  )
  values (p_user_id, 'cortesia_admin', 'cortesia', 0, 'admin', null, null, null, null, null)
  on conflict (trainer_id) do update set
    plan_code = 'cortesia_admin',
    status = 'cortesia',
    monthly_amount_cents = 0,
    trial_starts_at = null,
    trial_ends_at = null,
    current_period_end = null,
    next_billing_date = null,
    grace_period_ends_at = null,
    last_payment_failed_at = null,
    last_payment_failure_reason = null,
    retry_attempts = 0,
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

-- Ao confirmar o e-mail
create or replace function public.trg_apply_courtesy_on_confirm()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    perform public.apply_courtesy_grant_for(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_apply_courtesy_on_confirm on auth.users;
create trigger trg_apply_courtesy_on_confirm
  after update of email_confirmed_at on auth.users
  for each row
  execute function public.trg_apply_courtesy_on_confirm();

-- Ao criar/virar perfil de personal (caso o e-mail já esteja confirmado)
create or replace function public.trg_apply_courtesy_on_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role = 'personal' then
    perform public.apply_courtesy_grant_for(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_apply_courtesy_on_profile on public.profiles;
create trigger trg_apply_courtesy_on_profile
  after insert or update of role on public.profiles
  for each row
  execute function public.trg_apply_courtesy_on_profile();

-- ----------------------------------------------------------------------------
-- 3) RPCs do admin
-- ----------------------------------------------------------------------------
create or replace function public.admin_create_courtesy_grant(p_email text, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_id uuid;
begin
  perform public.assert_admin();

  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'E-mail inválido.' using errcode = '22023';
  end if;

  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'USUARIO_EXISTENTE: este e-mail já tem conta. Use "Trocar para cortesia" no usuário (cancela o Mercado Pago).'
      using errcode = '23505';
  end if;

  if exists (
    select 1 from public.courtesy_grants g where lower(g.email) = v_email and g.revoked_at is null
  ) then
    raise exception 'Já existe cortesia pré-concedida para este e-mail.' using errcode = '23505';
  end if;

  insert into public.courtesy_grants (email, note, granted_by)
  values (v_email, nullif(left(trim(coalesce(p_note, '')), 200), ''), auth.uid())
  returning id into v_id;

  perform public.admin_audit(
    'Cortesia pré-concedida',
    jsonb_build_object('grant_id', v_id, 'email', v_email)
  );
  return v_id;
end;
$$;

create or replace function public.admin_revoke_courtesy_grant(p_grant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  perform public.assert_admin();

  update public.courtesy_grants
  set revoked_at = now()
  where id = p_grant_id and revoked_at is null and redeemed_at is null
  returning email into v_email;

  if v_email is null then
    raise exception 'Pré-concessão não encontrada, já usada ou já revogada.' using errcode = 'P0002';
  end if;

  perform public.admin_audit(
    'Cortesia pré-concedida revogada',
    jsonb_build_object('grant_id', p_grant_id, 'email', v_email)
  );
end;
$$;

revoke execute on function public.admin_create_courtesy_grant(text, text) from public, anon;
revoke execute on function public.admin_revoke_courtesy_grant(uuid) from public, anon;
grant execute on function public.admin_create_courtesy_grant(text, text) to authenticated;
grant execute on function public.admin_revoke_courtesy_grant(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 4) Trava: cortesia com preapproval vivo só pela Edge Function (que cancela no MP)
-- ----------------------------------------------------------------------------
-- Chamadas de usuário (inclusive admin via admin_update_subscription) têm auth.uid(); a Edge
-- Function usa service role (auth.uid() nulo) e cancela o preapproval antes de gravar.
create or replace function public.guard_courtesy_requires_mp_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cortesia'
     and old.status is distinct from 'cortesia'
     and old.status <> 'cancelado'
     and old.provider_subscription_id is not null
     and auth.uid() is not null then
    raise exception 'CORTESIA_COM_MERCADO_PAGO: use "Trocar para cortesia" no painel, que cancela a assinatura no Mercado Pago antes.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_courtesy_requires_mp_cancel on public.trainer_subscriptions;
create trigger trg_guard_courtesy_requires_mp_cancel
  before update of status on public.trainer_subscriptions
  for each row
  execute function public.guard_courtesy_requires_mp_cancel();
